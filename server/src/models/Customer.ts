import mongoose, { Schema, Document, Types } from "mongoose";

export interface ICustomerAddress {
  _id?: Types.ObjectId;
  label: string;
  recipientName: string;
  phone: string;
  street: string;
  city: string;
  landmark?: string;
  isDefault: boolean;
}

export interface ICustomer extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  isVerified: boolean;
  verificationCode?: string;
  whatsappOptIn: boolean;
  savedBranchId?: Types.ObjectId;
  addresses: ICustomerAddress[];
  resetTokenHash?: string;
  resetTokenExpiresAt?: Date;
  status: "ACTIVE" | "SUSPENDED";
  createdAt: Date;
  updatedAt: Date;
}

const AddressSchema = new Schema<ICustomerAddress>(
  {
    label: { type: String, required: true, default: "Home" },
    recipientName: { type: String, required: true },
    phone: { type: String, required: true },
    street: { type: String, required: true },
    city: { type: String, required: true, default: "Lahore" },
    landmark: { type: String },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const CustomerSchema = new Schema<ICustomer>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    passwordHash: { type: String, required: true },
    isVerified: { type: Boolean, default: false },
    verificationCode: { type: String },
    whatsappOptIn: { type: Boolean, default: true },
    savedBranchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    addresses: [AddressSchema],
    resetTokenHash: { type: String },
    resetTokenExpiresAt: { type: Date },
    status: { type: String, enum: ["ACTIVE", "SUSPENDED"], default: "ACTIVE" },
  },
  { timestamps: true }
);

CustomerSchema.index({ tenantId: 1, email: 1 }, { unique: true });
CustomerSchema.index({ tenantId: 1, phone: 1 });

export const Customer = mongoose.model<ICustomer>("Customer", CustomerSchema);
