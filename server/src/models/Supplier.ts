import mongoose, { Schema, Document, Types } from "mongoose";

export interface ISupplierPayment {
  reference: string;
  amount: number;
  method: "BANK_TRANSFER" | "CASH" | "CHEQUE";
  paidAt: Date;
  notes?: string;
}

export interface ISupplier extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  ntn?: string;
  outstandingBalance: number;
  paymentHistory: ISupplierPayment[];
  status: "ACTIVE" | "INACTIVE";
  createdAt: Date;
  updatedAt: Date;
}

const SupplierSchema = new Schema<ISupplier>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    companyName: { type: String, required: true, trim: true },
    contactPerson: { type: String, default: "" },
    phone: { type: String, default: "" },
    email: { type: String, default: "", lowercase: true },
    address: { type: String, default: "" },
    city: { type: String, default: "Lahore" },
    ntn: { type: String },
    outstandingBalance: { type: Number, default: 0, min: 0 },
    paymentHistory: [
      {
        reference: String,
        amount: Number,
        method: { type: String, enum: ["BANK_TRANSFER", "CASH", "CHEQUE"], default: "BANK_TRANSFER" },
        paidAt: { type: Date, default: Date.now },
        notes: String,
      },
    ],
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
  },
  { timestamps: true }
);

SupplierSchema.index({ tenantId: 1, companyName: 1 }, { unique: true });

export const Supplier = mongoose.model<ISupplier>("Supplier", SupplierSchema);
