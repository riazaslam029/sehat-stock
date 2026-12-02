import mongoose, { Schema, Document, Types } from "mongoose";

export interface IPurchase extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  referenceNo: string;
  invoiceReference?: string;
  supplierId: Types.ObjectId;
  status: "DRAFT" | "PENDING" | "RECEIVED" | "CANCELLED";
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  notes?: string;
  createdBy?: Types.ObjectId;
  approvedBy?: Types.ObjectId;
  receivedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PurchaseSchema = new Schema<IPurchase>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    referenceNo: { type: String, required: true, trim: true, uppercase: true },
    invoiceReference: { type: String, trim: true },
    supplierId: { type: Schema.Types.ObjectId, ref: "Supplier", required: true },
    status: { type: String, enum: ["DRAFT", "PENDING", "RECEIVED", "CANCELLED"], default: "PENDING" },
    subtotal: { type: Number, required: true, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    approvedBy: { type: Schema.Types.ObjectId, ref: "User" },
    receivedAt: { type: Date },
  },
  { timestamps: true }
);

PurchaseSchema.index({ tenantId: 1, referenceNo: 1 }, { unique: true });

export const Purchase = mongoose.model<IPurchase>("Purchase", PurchaseSchema);

export interface IPurchaseItem extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  purchaseId: Types.ObjectId;
  medicineId: Types.ObjectId;
  batchNumber: string;
  manufacturingDate?: Date;
  expiryDate: Date;
  quantity: number;
  unitPrice: number;
  taxAmount: number;
  totalPrice: number;
}

const PurchaseItemSchema = new Schema<IPurchaseItem>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", required: true, index: true },
    medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true },
    batchNumber: { type: String, required: true, uppercase: true },
    manufacturingDate: { type: Date },
    expiryDate: { type: Date, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
  },
  { timestamps: true }
);

export const PurchaseItem = mongoose.model<IPurchaseItem>("PurchaseItem", PurchaseItemSchema);
