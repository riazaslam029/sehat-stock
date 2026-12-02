import { Router, Request, Response, NextFunction } from "express";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import {
  CustomerOrder,
  OrderItem,
  Prescription,
  MedicineBatch,
  StockMovement,
  Invoice,
  Notification,
  Delivery,
  OrderStatus,
} from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { AppError, runInTransaction } from "../utils/errors.js";
import { recordAuditLog } from "../services/auditService.js";
import { dispatchOrderNotification } from "../integrations/n8n/n8nService.js";

const router = Router();
router.use(authenticate, requireStaff);

const reviewRxSchema = z.object({
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNotes: z.string().optional(),
});

const updateStatusSchema = z.object({
  status: z.enum([
    "ACCEPTED",
    "PREPARING",
    "READY_FOR_PICKUP",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
    "CANCELLED",
    "REJECTED",
  ]),
  note: z.string().optional(),
  riderName: z.string().optional(),
  riderPhone: z.string().optional(),
});

async function allocateOrderFefoBatches(
  order: InstanceType<typeof CustomerOrder>,
  tenantId: string,
  actorId: string,
  session: any,
  notesPrefix: string
): Promise<void> {
  if (order.invoiceId) return;
  const orderItems = await OrderItem.find({ tenantId, orderId: order._id }).session(session);
  const now = new Date();

  for (const item of orderItems) {
    const batches = await MedicineBatch.find({
      tenantId,
      branchId: order.branchId,
      medicineId: item.medicineId,
      quantity: { $gt: 0 },
      expiryDate: { $gt: now },
      status: { $ne: "EXPIRED" },
    })
      .sort({ expiryDate: 1 })
      .session(session);

    const avail = batches.reduce((s, b) => s + b.quantity, 0);
    if (avail < item.quantity) {
      throw new AppError(
        `Insufficient stock for ${item.medicineName}. Available: ${avail}`,
        400,
        "INSUFFICIENT_STOCK"
      );
    }

    let remaining = item.quantity;
    const allocations = [];
    for (const b of batches) {
      if (remaining <= 0) break;
      const take = Math.min(b.quantity, remaining);
      b.quantity -= take;
      if (b.quantity === 0) b.status = "DEPLETED";
      await b.save({ session });

      allocations.push({ batchId: b._id, batchNumber: b.batchNumber, quantity: take });
      await StockMovement.create(
        [
          {
            tenantId,
            branchId: order.branchId,
            medicineId: item.medicineId,
            batchId: b._id,
            movementType: "ONLINE_ORDER",
            quantity: -take,
            balanceAfter: b.quantity,
            referenceId: order.orderNumber,
            referenceType: "CUSTOMER_ORDER",
            notes: `${notesPrefix} (${order.orderNumber})`,
            createdBy: actorId,
          },
        ],
        { session }
      );
      remaining -= take;
    }
    item.allocatedBatches = allocations;
    await item.save({ session });
  }

  const invNo = `INV-ORD-${order.orderNumber.split("-").pop()}`;
  const [inv] = await Invoice.create(
    [
      {
        tenantId,
        branchId: order.branchId,
        invoiceNumber: invNo,
        orderId: order._id,
        customerName: order.deliveryAddress?.recipientName || "Online Customer",
        customerPhone: order.deliveryAddress?.phone || "N/A",
        subtotal: order.subtotal,
        discountAmount: order.discountAmount,
        taxAmount: 0,
        netAmount: order.totalAmount,
        paymentMethod: order.paymentMethod,
      },
    ],
    { session }
  );
  order.invoiceId = inv._id;
}

// List pharmacy customer orders
router.get("/orders", requirePermission("ORDERS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orders = await CustomerOrder.find({ tenantId: req.tenantId! })
      .populate("customerId", "name email phone")
      .populate("branchId", "name code")
      .populate("prescriptionId", "originalName status reviewedByName reviewedAt")
      .sort({ createdAt: -1 })
      .lean();

    const orderIds = orders.map((o) => o._id);
    const items = await OrderItem.find({ tenantId: req.tenantId!, orderId: { $in: orderIds } }).lean();
    const map = new Map<string, typeof items>();
    for (const it of items) {
      const k = it.orderId.toString();
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(it);
    }

    res.json({
      success: true,
      data: orders.map((o) => ({ ...o, items: map.get(o._id.toString()) || [] })),
    });
  } catch (err) {
    next(err);
  }
});

// Update order status (with strict prescription guard + FEFO batch deduction on ACCEPTED)
router.patch(
  "/orders/:id/status",
  requirePermission("ORDERS"),
  validateBody(updateStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { status, note, riderName, riderPhone } = req.body as {
        status: OrderStatus;
        note?: string;
        riderName?: string;
        riderPhone?: string;
      };

      const updated = await runInTransaction(async (session) => {
        const order = await CustomerOrder.findOne({ _id: req.params.id, tenantId: req.tenantId! }).session(session);
        if (!order) throw new AppError("Order not found.", 404, "NOT_FOUND");

        // Block accepting/fulfilling prescription orders unless verified by pharmacist
        if (
          order.requiresPrescription &&
          order.prescriptionStatus !== "APPROVED" &&
          ["ACCEPTED", "PREPARING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY", "DELIVERED"].includes(status)
        ) {
          throw new AppError(
            "Prescription-only order cannot be accepted until an authorized pharmacist approves the prescription.",
            403,
            "PRESCRIPTION_NOT_APPROVED"
          );
        }

        if (status === "REJECTED" && order.prescriptionId) {
          await Prescription.updateOne(
            { _id: order.prescriptionId, tenantId: req.tenantId! },
            {
              $set: {
                status: "REJECTED",
                reviewedBy: req.auth!.id,
                reviewedByName: req.auth!.name,
                reviewedAt: new Date(),
                reviewNotes: note || "Rejected with customer order",
              },
            },
            { session }
          );
          order.prescriptionStatus = "REJECTED";
        }

        // Allocate FEFO batches when transitioning into ACCEPTED (if not already allocated)
        if (status === "ACCEPTED") {
          await allocateOrderFefoBatches(order, req.tenantId!, req.auth!.id, session, "FEFO allocation for customer order");
        }

        if (status === "OUT_FOR_DELIVERY") {
          await Delivery.findOneAndUpdate(
            { orderId: order._id, tenantId: req.tenantId! },
            {
              $set: {
                tenantId: req.tenantId!,
                branchId: order.branchId,
                orderId: order._id,
                riderName: riderName || "Assigned Rider",
                riderPhone: riderPhone || "+92 300 0000000",
                status: "IN_TRANSIT",
                dispatchedAt: new Date(),
              },
            },
            { upsert: true, session }
          );
        }

        if (status === "DELIVERED") {
          order.paymentStatus = "PAID";
          await Delivery.updateOne(
            { orderId: order._id, tenantId: req.tenantId! },
            { $set: { status: "DELIVERED", deliveredAt: new Date() } },
            { session }
          );
        }

        order.status = status;
        order.statusHistory.push({
          status,
          changedBy: req.auth!.name,
          note: note || `Order moved to ${status}`,
          timestamp: new Date(),
        });
        await order.save({ session });
        return order;
      });

      await Notification.create({
        tenantId: req.tenantId!,
        recipientType: "CUSTOMER",
        recipientId: updated.customerId,
        channel: "IN_APP",
        title: `Order ${updated.orderNumber}: ${status.replace(/_/g, " ")}`,
        message: note || `Your order status is now ${status.replace(/_/g, " ")}.`,
        type: "ORDER",
        metadata: { orderId: updated._id.toString(), status },
      });

      dispatchOrderNotification(req.tenantId!, updated.toObject() as unknown as Record<string, unknown>).catch(() => {});

      res.json({ success: true, data: updated });
    } catch (err) {
      next(err);
    }
  }
);

const pharmacistConfirmSchema = z.object({
  decision: z.enum(["APPROVE", "REJECT"]),
  reviewNotes: z.string().optional(),
});

// Single-click Pharmacist Rx Review + Order Confirmation (FEFO allocation + Invoice)
router.post(
  "/orders/:id/pharmacist-confirm",
  requirePermission("ORDERS"),
  validateBody(pharmacistConfirmSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { decision, reviewNotes } = req.body as { decision: "APPROVE" | "REJECT"; reviewNotes?: string };

      const result = await runInTransaction(async (session) => {
        const order = await CustomerOrder.findOne({ _id: req.params.id, tenantId: req.tenantId! }).session(session);
        if (!order) throw new AppError("Order not found.", 404, "NOT_FOUND");

        if (order.requiresPrescription && !req.auth!.permissions.includes("PRESCRIPTION_REVIEW")) {
          throw new AppError(
            "Pharmacist prescription review permission is required to confirm Rx orders.",
            403,
            "FORBIDDEN"
          );
        }

        if (order.prescriptionId) {
          const rxDoc = await Prescription.findOne({ _id: order.prescriptionId, tenantId: req.tenantId! }).session(
            session
          );
          if (rxDoc) {
            rxDoc.status = decision === "APPROVE" ? "APPROVED" : "REJECTED";
            rxDoc.reviewedBy = req.auth!.id as unknown as typeof rxDoc.reviewedBy;
            rxDoc.reviewedByName = req.auth!.name;
            rxDoc.reviewedAt = new Date();
            rxDoc.reviewNotes = reviewNotes || (decision === "APPROVE" ? "Verified by pharmacist" : "Rejected by pharmacist");
            rxDoc.auditHistory.push({
              action: decision === "APPROVE" ? "APPROVED" : "REJECTED",
              actorId: req.auth!.id as unknown as typeof rxDoc.customerId,
              actorRole: req.auth!.role,
              actorName: req.auth!.name,
              notes: rxDoc.reviewNotes,
              timestamp: new Date(),
            });
            await rxDoc.save({ session });
          }
        }

        if (decision === "REJECT") {
          if (order.requiresPrescription) order.prescriptionStatus = "REJECTED";
          order.status = "REJECTED";
          order.statusHistory.push({
            status: "REJECTED",
            changedBy: req.auth!.name,
            note: reviewNotes || "Rejected during pharmacist verification",
            timestamp: new Date(),
          });
          await order.save({ session });
          return order;
        }

        if (order.requiresPrescription && !order.prescriptionId) {
          throw new AppError("Cannot approve Rx order without uploaded prescription.", 400, "RX_REQUIRED");
        }

        // APPROVE: Approve Rx (if applicable) + Reserve FEFO Batches + Create Invoice
        if (order.requiresPrescription) order.prescriptionStatus = "APPROVED";
        await allocateOrderFefoBatches(
          order,
          req.tenantId!,
          req.auth!.id,
          session,
          `FEFO allocation confirmed by ${req.auth!.name}`
        );

        order.status = "ACCEPTED";
        order.statusHistory.push({
          status: "ACCEPTED",
          changedBy: req.auth!.name,
          note: reviewNotes
            ? `Pharmacist verified & confirmed order: ${reviewNotes}`
            : "Pharmacist verified & accepted order with FEFO allocation",
          timestamp: new Date(),
        });
        await order.save({ session });
        return order;
      });

      await Notification.create({
        tenantId: req.tenantId!,
        recipientType: "CUSTOMER",
        recipientId: result.customerId,
        channel: "IN_APP",
        title:
          decision === "APPROVE"
            ? `Order ${result.orderNumber} Confirmed by Pharmacist`
            : `Order ${result.orderNumber} Rejected`,
        message:
          decision === "APPROVE"
            ? `Pharmacist ${req.auth!.name} approved and confirmed your order (${result.orderNumber}).`
            : reviewNotes || `Pharmacist ${req.auth!.name} rejected order ${result.orderNumber}.`,
        type: "ORDER",
        metadata: { orderId: result._id.toString(), status: result.status },
      });

      await recordAuditLog({
        tenantId: req.tenantId!,
        actorType: "USER",
        actorId: req.auth!.id,
        actorRole: req.auth!.role,
        action: `ORDER_PHARMACIST_${decision}`,
        resourceType: "CustomerOrder",
        resourceId: result._id.toString(),
        details: { reviewNotes },
      });

      dispatchOrderNotification(req.tenantId!, result.toObject() as unknown as Record<string, unknown>).catch(() => {});
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

// Prescriptions Queue (Pharmacist / Owner / Admin)
router.get(
  "/prescriptions",
  requirePermission("PRESCRIPTION_REVIEW"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const list = await Prescription.find({ tenantId: req.tenantId! })
        .select("-storagePath")
        .populate("customerId", "name email phone")
        .populate("orderId", "orderNumber status totalAmount")
        .sort({ createdAt: -1 })
        .lean();
      res.json({ success: true, data: list });
    } catch (err) {
      next(err);
    }
  }
);

// Private prescription image download for authorized pharmacist/owner of that tenant only
router.get(
  "/prescriptions/:id/file",
  requirePermission("PRESCRIPTION_REVIEW"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rx = await Prescription.findOne({ _id: req.params.id, tenantId: req.tenantId! });
      if (!rx) throw new AppError("Prescription not found.", 404, "NOT_FOUND");
      if (!fs.existsSync(rx.storagePath)) throw new AppError("Stored file missing.", 404, "FILE_MISSING");
      res.type(rx.mimeType);
      res.sendFile(path.resolve(rx.storagePath));
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  "/prescriptions/:id/review",
  requirePermission("PRESCRIPTION_REVIEW"),
  validateBody(reviewRxSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { decision, reviewNotes } = req.body;
      const rx = await runInTransaction(async (session) => {
        const doc = await Prescription.findOne({ _id: req.params.id, tenantId: req.tenantId! }).session(session);
        if (!doc) throw new AppError("Prescription not found.", 404, "NOT_FOUND");

        doc.status = decision;
        doc.reviewedBy = req.auth!.id as unknown as typeof doc.reviewedBy;
        doc.reviewedByName = req.auth!.name;
        doc.reviewedAt = new Date();
        doc.reviewNotes = reviewNotes;
        doc.auditHistory.push({
          action: decision,
          actorId: req.auth!.id as unknown as typeof doc.customerId,
          actorRole: req.auth!.role,
          actorName: req.auth!.name,
          notes: reviewNotes,
          timestamp: new Date(),
        });
        await doc.save({ session });

        if (doc.orderId) {
          const order = await CustomerOrder.findOne({ _id: doc.orderId, tenantId: req.tenantId! }).session(session);
          if (order) {
            order.prescriptionStatus = decision;
            if (decision === "REJECTED") {
              order.status = "REJECTED";
            } else if (order.status === "PRESCRIPTION_REVIEW") {
              order.status = "PENDING";
            }
            order.statusHistory.push({
              status: order.status,
              changedBy: req.auth!.name,
              note: `Pharmacist ${decision.toLowerCase()} prescription${reviewNotes ? `: ${reviewNotes}` : ""}`,
              timestamp: new Date(),
            });
            await order.save({ session });
          }
        }
        return doc;
      });

      await Notification.create({
        tenantId: req.tenantId!,
        recipientType: "CUSTOMER",
        recipientId: rx.customerId,
        channel: "IN_APP",
        title: `Prescription ${decision}`,
        message: `Pharmacist ${req.auth!.name} ${decision.toLowerCase()} your uploaded prescription.`,
        type: "PRESCRIPTION",
        metadata: { prescriptionId: rx._id.toString() },
      });

      await recordAuditLog({
        tenantId: req.tenantId!,
        actorType: "USER",
        actorId: req.auth!.id,
        actorRole: req.auth!.role,
        action: `PRESCRIPTION_${decision}`,
        resourceType: "Prescription",
        resourceId: rx._id.toString(),
        details: { reviewNotes },
      });

      res.json({ success: true, data: rx });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
