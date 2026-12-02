import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import {
  Medicine,
  MedicineBatch,
  Sale,
  SaleItem,
  Invoice,
  StockMovement,
  Tenant,
  User,
} from "../models/index.js";
import { AppError, runInTransaction } from "../utils/errors.js";
import { AuthContext } from "../middleware/auth.js";
import { recordAuditLog } from "./auditService.js";

export interface PosCheckoutInput {
  branchId?: string;
  items: Array<{
    medicineId: string;
    batchId?: string;
    quantity: number;
  }>;
  discountPercent?: number;
  ownerApprovalPassword?: string;
  paymentMethod: "CASH" | "CARD" | "EASYPAISA" | "JAZZCASH" | "BANK_TRANSFER";
  amountTendered?: number;
  customerName?: string;
  customerPhone?: string;
  rxVerified?: boolean;
}

export async function getPosCatalog(tenantId: string, branchId?: string) {
  const now = new Date();
  const meds = await Medicine.find({ tenantId, status: "ACTIVE" }).sort({ brandName: 1 }).lean();

  const batchFilter: Record<string, unknown> = {
    tenantId,
    quantity: { $gt: 0 },
    expiryDate: { $gt: now }, // Never sell expired medicine
    status: { $ne: "EXPIRED" },
  };
  if (branchId) batchFilter.branchId = branchId;

  const batches = await MedicineBatch.find(batchFilter).sort({ expiryDate: 1 }).lean(); // FEFO order

  const batchMap = new Map<string, typeof batches>();
  for (const b of batches) {
    const key = b.medicineId.toString();
    if (!batchMap.has(key)) batchMap.set(key, []);
    batchMap.get(key)!.push(b);
  }

  return meds.map((m) => {
    const validBatches = batchMap.get(m._id.toString()) || [];
    const totalStock = validBatches.reduce((sum, b) => sum + b.quantity, 0);
    const primaryBatch = validBatches[0] || null;
    return {
      ...m,
      totalStock,
      primaryBatch,
      batches: validBatches,
      sellingPrice: primaryBatch ? primaryBatch.sellingPrice : m.baseSellingPrice,
    };
  });
}

export async function processPosSale(auth: AuthContext, tenantId: string, input: PosCheckoutInput) {
  if (!input.items || input.items.length === 0) {
    throw new AppError("Cart cannot be empty.", 400, "EMPTY_CART");
  }

  const tenant = await Tenant.findById(tenantId);
  if (!tenant) throw new AppError("Tenant not found.", 404, "TENANT_NOT_FOUND");

  const branchId = input.branchId || auth.branchId;
  if (!branchId) throw new AppError("Branch ID is required for POS checkout.", 400, "BRANCH_REQUIRED");

  const discountPercent = Math.min(100, Math.max(0, Number(input.discountPercent || 0)));
  const maxStaffDiscount = tenant.settings?.staffMaxDiscountPercent ?? 3;
  let discountAuthorizedBy: mongoose.Types.ObjectId | undefined;

  const privilegedRoles = ["PHARMACY_OWNER", "PHARMACY_ADMIN", "PHARMACY_MANAGER"];
  if (discountPercent > maxStaffDiscount && !privilegedRoles.includes(auth.role)) {
    if (!input.ownerApprovalPassword) {
      throw new AppError(
        `Discount of ${discountPercent}% exceeds staff limit (${maxStaffDiscount}%). Owner authorization required.`,
        403,
        "OWNER_AUTH_REQUIRED",
        { maxAllowed: maxStaffDiscount, requiresOwnerAuth: true }
      );
    }

    const owners = await User.find({
      tenantId,
      role: { $in: ["PHARMACY_OWNER", "PHARMACY_ADMIN"] },
      status: "ACTIVE",
    });

    let authorizedOwner = null;
    for (const owner of owners) {
      const match = await bcrypt.compare(input.ownerApprovalPassword, owner.passwordHash);
      if (match) {
        authorizedOwner = owner;
        break;
      }
    }

    if (!authorizedOwner) {
      throw new AppError("Invalid owner authorization password.", 403, "INVALID_OWNER_AUTH", {
        requiresOwnerAuth: true,
      });
    }
    discountAuthorizedBy = authorizedOwner._id;
  }

  const now = new Date();
  const invoiceNumber = `INV-${now.getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;

  const result = await runInTransaction(async (session) => {
    let subtotal = 0;
    const allocatedLines: Array<{
      medicineId: mongoose.Types.ObjectId;
      batchId: mongoose.Types.ObjectId;
      batchNumber: string;
      medicineName: string;
      quantity: number;
      unitPrice: number;
      totalPrice: number;
      balanceAfter: number;
    }> = [];

    for (const item of input.items) {
      if (item.quantity <= 0) {
        throw new AppError("Quantity must be greater than zero.", 400, "INVALID_QTY");
      }

      const med = await Medicine.findOne({ _id: item.medicineId, tenantId, status: "ACTIVE" }).session(
        session
      );
      if (!med) {
        throw new AppError(`Medicine ${item.medicineId} not found in tenant catalog.`, 404, "MED_NOT_FOUND");
      }

      // If a specific batchId is requested, validate it isn't expired; otherwise allocate FEFO across batches
      if (item.batchId) {
        const batch = await MedicineBatch.findOne({
          _id: item.batchId,
          tenantId,
          medicineId: med._id,
        }).session(session);

        if (!batch) {
          throw new AppError("Selected batch not found for this pharmacy.", 404, "BATCH_NOT_FOUND");
        }
        if (batch.expiryDate <= now || batch.status === "EXPIRED") {
          throw new AppError(
            `Batch ${batch.batchNumber} (${med.brandName}) is expired and cannot be sold.`,
            400,
            "EXPIRED_BATCH_BLOCKED"
          );
        }
        if (batch.quantity < item.quantity) {
          throw new AppError(
            `Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.quantity}`,
            400,
            "INSUFFICIENT_STOCK"
          );
        }

        batch.quantity -= item.quantity;
        if (batch.quantity === 0) batch.status = "DEPLETED";
        await batch.save({ session });

        const lineTotal = Number((item.quantity * batch.sellingPrice).toFixed(2));
        subtotal += lineTotal;
        allocatedLines.push({
          medicineId: med._id,
          batchId: batch._id,
          batchNumber: batch.batchNumber,
          medicineName: med.brandName,
          quantity: item.quantity,
          unitPrice: batch.sellingPrice,
          totalPrice: lineTotal,
          balanceAfter: batch.quantity,
        });
      } else {
        // Automatic FEFO allocation across non-expired batches sorted by expiryDate ASC
        const validBatches = await MedicineBatch.find({
          tenantId,
          branchId,
          medicineId: med._id,
          quantity: { $gt: 0 },
          expiryDate: { $gt: now },
          status: { $ne: "EXPIRED" },
        })
          .sort({ expiryDate: 1 })
          .session(session);

        const totalAvail = validBatches.reduce((s, b) => s + b.quantity, 0);
        if (totalAvail < item.quantity) {
          throw new AppError(
            `Insufficient unexpired stock for ${med.brandName}. Available: ${totalAvail}, Requested: ${item.quantity}`,
            400,
            "INSUFFICIENT_STOCK"
          );
        }

        let remainingNeeded = item.quantity;
        for (const batch of validBatches) {
          if (remainingNeeded <= 0) break;
          const take = Math.min(batch.quantity, remainingNeeded);
          batch.quantity -= take;
          if (batch.quantity === 0) batch.status = "DEPLETED";
          await batch.save({ session });

          const lineTotal = Number((take * batch.sellingPrice).toFixed(2));
          subtotal += lineTotal;
          allocatedLines.push({
            medicineId: med._id,
            batchId: batch._id,
            batchNumber: batch.batchNumber,
            medicineName: med.brandName,
            quantity: take,
            unitPrice: batch.sellingPrice,
            totalPrice: lineTotal,
            balanceAfter: batch.quantity,
          });

          remainingNeeded -= take;
        }
      }
    }

    const discountAmount = Number(((subtotal * discountPercent) / 100).toFixed(2));
    const taxPercent = tenant.settings?.taxPercent || 0;
    const taxAmount = Number((((subtotal - discountAmount) * taxPercent) / 100).toFixed(2));
    const totalAmount = Number((subtotal - discountAmount + taxAmount).toFixed(2));
    const amountTendered = Number(input.amountTendered || totalAmount);
    const changeDue = input.paymentMethod === "CASH" ? Math.max(0, Number((amountTendered - totalAmount).toFixed(2))) : 0;

    const [sale] = await Sale.create(
      [
        {
          tenantId,
          branchId,
          invoiceNo: invoiceNumber,
          cashierId: auth.id,
          customerName: input.customerName?.trim() || "Walk-in Patient",
          customerPhone: input.customerPhone?.trim() || "N/A",
          subtotal,
          discountPercent,
          discountAmount,
          discountAuthorizedBy,
          taxAmount,
          totalAmount,
          paymentMethod: input.paymentMethod,
          amountTendered,
          changeDue,
          rxVerified: Boolean(input.rxVerified),
          status: "COMPLETED",
        },
      ],
      { session }
    );

    const createdItems = [];
    for (const line of allocatedLines) {
      const [si] = await SaleItem.create(
        [
          {
            tenantId,
            saleId: sale._id,
            medicineId: line.medicineId,
            batchId: line.batchId,
            batchNumber: line.batchNumber,
            medicineName: line.medicineName,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            totalPrice: line.totalPrice,
            returnedQuantity: 0,
          },
        ],
        { session }
      );
      createdItems.push(si);

      await StockMovement.create(
        [
          {
            tenantId,
            branchId,
            medicineId: line.medicineId,
            batchId: line.batchId,
            movementType: "SALE",
            quantity: -line.quantity,
            balanceAfter: line.balanceAfter,
            referenceId: invoiceNumber,
            referenceType: "SALE_INVOICE",
            notes: `POS sale by ${auth.name} (FEFO batch ${line.batchNumber})`,
            createdBy: auth.id,
          },
        ],
        { session }
      );
    }

    const [invoice] = await Invoice.create(
      [
        {
          tenantId,
          branchId,
          invoiceNumber,
          saleId: sale._id,
          customerName: sale.customerName,
          customerPhone: sale.customerPhone,
          subtotal,
          discountAmount,
          taxAmount,
          netAmount: totalAmount,
          paymentMethod: input.paymentMethod,
        },
      ],
      { session }
    );

    return { sale, invoice, items: createdItems };
  });

  await recordAuditLog({
    tenantId,
    actorType: "USER",
    actorId: auth.id,
    actorRole: auth.role,
    action: "POS_SALE_COMPLETED",
    resourceType: "Sale",
    resourceId: result.sale._id.toString(),
    details: {
      invoiceNumber,
      totalAmount: result.sale.totalAmount,
      discountPercent,
      discountAuthorizedBy: discountAuthorizedBy?.toString(),
    },
  });

  return result;
}
