import { Router, Request, Response, NextFunction } from "express";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  Customer,
  CustomerOrder,
  OrderItem,
  Prescription,
  Medicine,
  MedicineBatch,
  Pharmacy,
  Branch,
  Notification,
} from "../models/index.js";
import { authenticate, requireCustomer } from "../middleware/auth.js";
import { validateBody } from "../middleware/errorHandler.js";
import { prescriptionUpload } from "../middleware/upload.js";
import { AppError, runInTransaction } from "../utils/errors.js";
import { notifyCustomerOrderEvent } from "../integrations/orderNotificationService.js";

const router = Router();
router.use(authenticate, requireCustomer);

const addressSchema = z.object({
  label: z.string().min(1).default("Home"),
  recipientName: z.string().min(2),
  phone: z.string().min(7),
  street: z.string().min(4),
  city: z.string().min(2),
  landmark: z.string().optional(),
  isDefault: z.boolean().optional().default(false),
});

const placeOrderSchema = z.object({
  branchId: z.string().min(1),
  items: z
    .array(
      z.object({
        medicineId: z.string().min(1),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
  fulfillmentType: z.enum(["PICKUP", "DELIVERY"]),
  deliveryAddress: z
    .object({
      recipientName: z.string().min(2),
      phone: z.string().min(7),
      street: z.string().min(4),
      city: z.string().min(2),
      landmark: z.string().optional(),
    })
    .optional(),
  paymentMethod: z.enum(["COD", "PAY_AT_PHARMACY", "MANUAL_TRANSFER"]),
  paymentReference: z.string().optional(),
  prescriptionId: z.string().optional(),
  customerNotes: z.string().optional(),
});

// Profile & Dashboard
router.get("/profile", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await Customer.findOne({ _id: req.auth!.id, tenantId: req.tenantId! })
      .select("-passwordHash -resetTokenHash -verificationCode")
      .lean();
    if (!customer) throw new AppError("Customer not found.", 404, "NOT_FOUND");
    const pharmacy = await Pharmacy.findOne({ tenantId: req.tenantId! })
      .select("name slug phone address city businessHours deliveryFee freeDeliveryThreshold")
      .lean();
    res.json({ success: true, data: { customer, pharmacy } });
  } catch (err) {
    next(err);
  }
});

router.patch("/profile", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const allowed: Record<string, unknown> = {};
    if (typeof req.body.name === "string") allowed.name = req.body.name.trim();
    if (typeof req.body.phone === "string") allowed.phone = req.body.phone.trim();
    if (typeof req.body.whatsappOptIn === "boolean") allowed.whatsappOptIn = req.body.whatsappOptIn;
    if (typeof req.body.savedBranchId === "string") allowed.savedBranchId = req.body.savedBranchId;

    const customer = await Customer.findOneAndUpdate(
      { _id: req.auth!.id, tenantId: req.tenantId! },
      { $set: allowed },
      { new: true }
    ).select("-passwordHash");
    res.json({ success: true, data: customer });
  } catch (err) {
    next(err);
  }
});

router.post("/change-password", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || String(newPassword).length < 6) {
      throw new AppError("New password must be at least 6 characters.", 400, "VALIDATION_ERROR");
    }
    const customer = await Customer.findOne({ _id: req.auth!.id, tenantId: req.tenantId! });
    if (!customer) throw new AppError("Customer not found.", 404, "NOT_FOUND");
    const ok = await bcrypt.compare(currentPassword, customer.passwordHash);
    if (!ok) throw new AppError("Current password is incorrect.", 401, "INVALID_PASSWORD");
    customer.passwordHash = await bcrypt.hash(newPassword, 10);
    await customer.save();
    res.json({ success: true, message: "Password updated." });
  } catch (err) {
    next(err);
  }
});

router.post("/addresses", validateBody(addressSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await Customer.findOne({ _id: req.auth!.id, tenantId: req.tenantId! });
    if (!customer) throw new AppError("Customer not found.", 404, "NOT_FOUND");
    if (req.body.isDefault) {
      customer.addresses.forEach((a) => (a.isDefault = false));
    }
    customer.addresses.push(req.body);
    await customer.save();
    res.status(201).json({ success: true, data: customer.addresses });
  } catch (err) {
    next(err);
  }
});

router.delete("/addresses/:addressId", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const customer = await Customer.findOne({ _id: req.auth!.id, tenantId: req.tenantId! });
    if (!customer) throw new AppError("Customer not found.", 404, "NOT_FOUND");
    customer.addresses = customer.addresses.filter((a) => a._id?.toString() !== req.params.addressId);
    await customer.save();
    res.json({ success: true, data: customer.addresses });
  } catch (err) {
    next(err);
  }
});

// Upload Prescription (Private file storage — NOT publicly accessible)
router.post(
  "/prescriptions",
  prescriptionUpload.single("file"),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) throw new AppError("Prescription file is required.", 400, "FILE_REQUIRED");

      let branchId = typeof req.body.branchId === "string" ? req.body.branchId : req.auth?.branchId;
      if (!branchId) {
        const b = await Branch.findOne({ tenantId: req.tenantId! });
        branchId = b?._id.toString();
      }
      if (!branchId) throw new AppError("Branch not found.", 400, "BRANCH_REQUIRED");

      const rx = await Prescription.create({
        tenantId: req.tenantId!,
        branchId,
        customerId: req.auth!.id,
        fileName: req.file.filename,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        fileSize: req.file.size,
        storagePath: req.file.path,
        doctorName: req.body.doctorName || undefined,
        notes: req.body.notes || undefined,
        status: "PENDING_REVIEW",
        auditHistory: [
          {
            action: "UPLOADED",
            actorId: req.auth!.id,
            actorRole: "CUSTOMER",
            actorName: req.auth!.name,
            notes: "Uploaded via customer portal",
            timestamp: new Date(),
          },
        ],
      });

      await Notification.create({
        tenantId: req.tenantId!,
        recipientType: "USER",
        channel: "IN_APP",
        title: "New Prescription Uploaded",
        message: `${req.auth!.name} uploaded a prescription (${req.file.originalname}) for pharmacist review.`,
        type: "PRESCRIPTION",
        metadata: { prescriptionId: rx._id.toString() },
      });

      res.status(201).json({ success: true, data: rx });
    } catch (err) {
      next(err);
    }
  }
);

router.get("/prescriptions", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const list = await Prescription.find({ tenantId: req.tenantId!, customerId: req.auth!.id })
      .select("-storagePath")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ success: true, data: list });
  } catch (err) {
    next(err);
  }
});

// Secure private prescription file download (owner customer only)
router.get("/prescriptions/:id/file", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const rx = await Prescription.findOne({
      _id: req.params.id,
      tenantId: req.tenantId!,
      customerId: req.auth!.id,
    });
    if (!rx) throw new AppError("Prescription not found.", 404, "NOT_FOUND");
    if (!fs.existsSync(rx.storagePath)) throw new AppError("Stored file missing.", 404, "FILE_MISSING");
    res.type(rx.mimeType);
    res.sendFile(path.resolve(rx.storagePath));
  } catch (err) {
    next(err);
  }
});

// Place Customer Order
router.post("/orders", validateBody(placeOrderSchema), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const data = req.body;
    if (data.fulfillmentType === "DELIVERY" && !data.deliveryAddress) {
      throw new AppError("Delivery address is required for home delivery.", 400, "ADDRESS_REQUIRED");
    }

    const pharmacy = await Pharmacy.findOne({ tenantId: req.tenantId! });
    const branch = await Branch.findOne({ _id: data.branchId, tenantId: req.tenantId!, status: "ACTIVE" });
    if (!branch) throw new AppError("Selected branch not found.", 404, "BRANCH_NOT_FOUND");

    const orderNumber = `ORD-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;

    const created = await runInTransaction(async (session) => {
      let subtotal = 0;
      let requiresPrescription = false;
      const lineItems: Array<{
        medicineId: string;
        medicineName: string;
        genericName: string;
        strength: string;
        quantity: number;
        unitPrice: number;
        totalPrice: number;
        requiresPrescription: boolean;
      }> = [];

      const now = new Date();
      for (const item of data.items) {
        const med = await Medicine.findOne({
          _id: item.medicineId,
          tenantId: req.tenantId!,
          status: "ACTIVE",
        }).session(session);
        if (!med) throw new AppError("Medicine not found in pharmacy catalog.", 404, "MED_NOT_FOUND");

        const validBatches = await MedicineBatch.find({
          tenantId: req.tenantId!,
          branchId: branch._id,
          medicineId: med._id,
          quantity: { $gt: 0 },
          expiryDate: { $gt: now },
          status: { $ne: "EXPIRED" },
        })
          .sort({ expiryDate: 1 })
          .session(session);

        const avail = validBatches.reduce((s, b) => s + b.quantity, 0);
        if (avail < item.quantity) {
          throw new AppError(
            `${med.brandName} has insufficient stock (${avail} available).`,
            400,
            "INSUFFICIENT_STOCK"
          );
        }

        if (med.requiresPrescription) requiresPrescription = true;

        const unitPrice = validBatches[0]?.sellingPrice ?? med.baseSellingPrice;
        const totalPrice = Number((unitPrice * item.quantity).toFixed(2));
        subtotal += totalPrice;

        lineItems.push({
          medicineId: med._id.toString(),
          medicineName: med.brandName,
          genericName: med.genericName,
          strength: med.strength,
          quantity: item.quantity,
          unitPrice,
          totalPrice,
          requiresPrescription: med.requiresPrescription,
        });
      }

      let rxDoc = null;
      if (requiresPrescription) {
        if (!data.prescriptionId) {
          throw new AppError(
            "One or more items require a valid prescription upload before placing this order.",
            400,
            "PRESCRIPTION_REQUIRED"
          );
        }
        rxDoc = await Prescription.findOne({
          _id: data.prescriptionId,
          tenantId: req.tenantId!,
          customerId: req.auth!.id,
        }).session(session);
        if (!rxDoc) throw new AppError("Uploaded prescription not found.", 404, "RX_NOT_FOUND");
        if (rxDoc.status === "REJECTED") {
          throw new AppError("Rejected prescription cannot be used for ordering.", 400, "RX_REJECTED");
        }
      }

      const deliveryCharge =
        data.fulfillmentType === "DELIVERY"
          ? subtotal >= (pharmacy?.freeDeliveryThreshold ?? 2500)
            ? 0
            : pharmacy?.deliveryFee ?? 150
          : 0;

      const totalAmount = Number((subtotal + deliveryCharge).toFixed(2));

      const initialStatus = requiresPrescription
        ? rxDoc?.status === "APPROVED"
          ? "PENDING"
          : "PRESCRIPTION_REVIEW"
        : "PENDING";

      const paymentStatus = data.paymentMethod === "MANUAL_TRANSFER" ? "PENDING_VERIFICATION" : "UNPAID";

      const [order] = await CustomerOrder.create(
        [
          {
            tenantId: req.tenantId!,
            branchId: branch._id,
            customerId: req.auth!.id,
            orderNumber,
            subtotal,
            discountAmount: 0,
            deliveryCharge,
            totalAmount,
            fulfillmentType: data.fulfillmentType,
            deliveryAddress: data.deliveryAddress,
            paymentMethod: data.paymentMethod,
            paymentStatus,
            paymentReference: data.paymentReference,
            requiresPrescription,
            prescriptionId: rxDoc?._id,
            prescriptionStatus: requiresPrescription
              ? rxDoc?.status === "APPROVED"
                ? "APPROVED"
                : "PENDING_REVIEW"
              : "NOT_REQUIRED",
            status: initialStatus,
            statusHistory: [
              {
                status: initialStatus,
                changedBy: req.auth!.name,
                note: requiresPrescription
                  ? "Order placed and queued for pharmacist prescription review"
                  : "Order placed by customer",
                timestamp: new Date(),
              },
            ],
            customerNotes: data.customerNotes,
          },
        ],
        { session }
      );

      for (const li of lineItems) {
        await OrderItem.create(
          [
            {
              tenantId: req.tenantId!,
              orderId: order._id,
              ...li,
            },
          ],
          { session }
        );
      }

      if (rxDoc) {
        rxDoc.orderId = order._id;
        await rxDoc.save({ session });
      }

      return { order, items: lineItems };
    });

    await Notification.create({
      tenantId: req.tenantId!,
      recipientType: "USER",
      channel: "IN_APP",
      title: `New Customer Order ${orderNumber}`,
      message: `${req.auth!.name} placed a ${data.fulfillmentType} order (PKR ${created.order.totalAmount}).`,
      type: "ORDER",
      metadata: { orderId: created.order._id.toString() },
    });

    // Dispatch WhatsApp/n8n order confirmation event (non-blocking)
    notifyCustomerOrderEvent(req.tenantId!, created.order).catch(() => {});

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    next(err);
  }
});

router.get("/orders", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const orders = await CustomerOrder.find({ tenantId: req.tenantId!, customerId: req.auth!.id })
      .populate("branchId", "name address phone")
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

router.post("/orders/:id/cancel", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const order = await CustomerOrder.findOne({
      _id: req.params.id,
      tenantId: req.tenantId!,
      customerId: req.auth!.id,
    });
    if (!order) throw new AppError("Order not found.", 404, "NOT_FOUND");
    if (!["PENDING", "PRESCRIPTION_REVIEW"].includes(order.status)) {
      throw new AppError("Only pending orders can be cancelled by the customer.", 400, "CANNOT_CANCEL");
    }

    order.status = "CANCELLED";
    order.statusHistory.push({
      status: "CANCELLED",
      changedBy: req.auth!.name,
      note: req.body?.reason || "Cancelled by customer",
      timestamp: new Date(),
    });
    await order.save();
    notifyCustomerOrderEvent(req.tenantId!, order, { note: req.body?.reason || "Cancelled by customer" }).catch(() => {});
    res.json({ success: true, data: order });
  } catch (err) {
    next(err);
  }
});

router.get("/notifications", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await Notification.find({
      tenantId: req.tenantId!,
      recipientType: "CUSTOMER",
      recipientId: req.auth!.id,
    })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

router.patch("/notifications/read-all", async (req: Request, res: Response, next: NextFunction) => {
  try {
    await Notification.updateMany(
      { tenantId: req.tenantId!, recipientType: "CUSTOMER", recipientId: req.auth!.id, isRead: false },
      { $set: { isRead: true } }
    );
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

export default router;
