import mongoose, { Schema, Document, Types } from "mongoose";

export interface IReturnLineItem {
  saleItemId: Types.ObjectId;
  medicineId: Types.ObjectId;
  batchId: Types.ObjectId;
  batchNumber: string;
  medicineName: string;
  quantity: number;
  unitRefundPrice: number;
  totalRefund: number;
  restoredToBatch: boolean;
}

export interface IReturn extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  returnNumber: string;
  invoiceId: Types.ObjectId;
  invoiceNumber: string;
  saleId: Types.ObjectId;
  processedBy: Types.ObjectId;
  reason: string;
  refundAmount: number;
  refundMethod: "CASH" | "STORE_CREDIT" | "CARD";
  items: IReturnLineItem[];
  status: "COMPLETED";
  createdAt: Date;
  updatedAt: Date;
}

const ReturnSchema = new Schema<IReturn>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    returnNumber: { type: String, required: true, uppercase: true },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice", required: true },
    invoiceNumber: { type: String, required: true },
    saleId: { type: Schema.Types.ObjectId, ref: "Sale", required: true },
    processedBy: { type: Schema.Types.ObjectId, ref: "User", required: true },
    reason: { type: String, required: true, trim: true },
    refundAmount: { type: Number, required: true, min: 0 },
    refundMethod: { type: String, enum: ["CASH", "STORE_CREDIT", "CARD"], default: "CASH" },
    items: [
      {
        saleItemId: { type: Schema.Types.ObjectId, ref: "SaleItem", required: true },
        medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true },
        batchId: { type: Schema.Types.ObjectId, ref: "MedicineBatch", required: true },
        batchNumber: String,
        medicineName: String,
        quantity: { type: Number, required: true, min: 1 },
        unitRefundPrice: { type: Number, required: true, min: 0 },
        totalRefund: { type: Number, required: true, min: 0 },
        restoredToBatch: { type: Boolean, default: true },
      },
    ],
    status: { type: String, enum: ["COMPLETED"], default: "COMPLETED" },
  },
  { timestamps: true }
);

ReturnSchema.index({ tenantId: 1, returnNumber: 1 }, { unique: true });

export const Return = mongoose.model<IReturn>("Return", ReturnSchema);

export interface IStockMovement extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  medicineId: Types.ObjectId;
  batchId: Types.ObjectId;
  movementType: "PURCHASE" | "SALE" | "RETURN" | "ADJUSTMENT" | "EXPIRED" | "DAMAGE" | "ONLINE_ORDER";
  quantity: number;
  balanceAfter: number;
  referenceId?: string;
  referenceType?: string;
  notes?: string;
  createdBy?: Types.ObjectId;
  createdAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true, index: true },
    batchId: { type: Schema.Types.ObjectId, ref: "MedicineBatch", required: true },
    movementType: {
      type: String,
      required: true,
      enum: ["PURCHASE", "SALE", "RETURN", "ADJUSTMENT", "EXPIRED", "DAMAGE", "ONLINE_ORDER"],
    },
    quantity: { type: Number, required: true },
    balanceAfter: { type: Number, required: true },
    referenceId: { type: String },
    referenceType: { type: String },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

export const StockMovement = mongoose.model<IStockMovement>("StockMovement", StockMovementSchema);
