import mongoose, { Schema, Document, Types } from "mongoose";

export interface ISale extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  invoiceNo: string;
  cashierId: Types.ObjectId;
  customerId?: Types.ObjectId;
  customerName: string;
  customerPhone: string;
  subtotal: number;
  discountPercent: number;
  discountAmount: number;
  discountAuthorizedBy?: Types.ObjectId;
  taxAmount: number;
  totalAmount: number;
  paymentMethod: "CASH" | "CARD" | "EASYPAISA" | "JAZZCASH" | "BANK_TRANSFER";
  amountTendered: number;
  changeDue: number;
  rxVerified: boolean;
  status: "COMPLETED" | "PARTIALLY_REFUNDED" | "REFUNDED";
  createdAt: Date;
  updatedAt: Date;
}

const SaleSchema = new Schema<ISale>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    invoiceNo: { type: String, required: true, uppercase: true },
    cashierId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer" },
    customerName: { type: String, default: "Walk-in Patient" },
    customerPhone: { type: String, default: "N/A" },
    subtotal: { type: Number, required: true, min: 0 },
    discountPercent: { type: Number, default: 0, min: 0, max: 100 },
    discountAmount: { type: Number, default: 0, min: 0 },
    discountAuthorizedBy: { type: Schema.Types.ObjectId, ref: "User" },
    taxAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ["CASH", "CARD", "EASYPAISA", "JAZZCASH", "BANK_TRANSFER"],
      default: "CASH",
    },
    amountTendered: { type: Number, default: 0 },
    changeDue: { type: Number, default: 0 },
    rxVerified: { type: Boolean, default: false },
    status: { type: String, enum: ["COMPLETED", "PARTIALLY_REFUNDED", "REFUNDED"], default: "COMPLETED" },
  },
  { timestamps: true }
);

SaleSchema.index({ tenantId: 1, invoiceNo: 1 }, { unique: true });

export const Sale = mongoose.model<ISale>("Sale", SaleSchema);

export interface ISaleItem extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  saleId: Types.ObjectId;
  medicineId: Types.ObjectId;
  batchId: Types.ObjectId;
  batchNumber: string;
  medicineName: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  returnedQuantity: number;
}

const SaleItemSchema = new Schema<ISaleItem>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    saleId: { type: Schema.Types.ObjectId, ref: "Sale", required: true, index: true },
    medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true },
    batchId: { type: Schema.Types.ObjectId, ref: "MedicineBatch", required: true },
    batchNumber: { type: String, required: true },
    medicineName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
    returnedQuantity: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

export const SaleItem = mongoose.model<ISaleItem>("SaleItem", SaleItemSchema);

export interface IInvoice extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  invoiceNumber: string;
  saleId?: Types.ObjectId;
  orderId?: Types.ObjectId;
  customerName: string;
  customerPhone: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  netAmount: number;
  paymentMethod: string;
  createdAt: Date;
  updatedAt: Date;
}

const InvoiceSchema = new Schema<IInvoice>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    invoiceNumber: { type: String, required: true, uppercase: true },
    saleId: { type: Schema.Types.ObjectId, ref: "Sale" },
    orderId: { type: Schema.Types.ObjectId, ref: "CustomerOrder" },
    customerName: { type: String, default: "Walk-in Patient" },
    customerPhone: { type: String, default: "N/A" },
    subtotal: { type: Number, required: true },
    discountAmount: { type: Number, default: 0 },
    taxAmount: { type: Number, default: 0 },
    netAmount: { type: Number, required: true },
    paymentMethod: { type: String, required: true },
  },
  { timestamps: true }
);

InvoiceSchema.index({ tenantId: 1, invoiceNumber: 1 }, { unique: true });

export const Invoice = mongoose.model<IInvoice>("Invoice", InvoiceSchema);
