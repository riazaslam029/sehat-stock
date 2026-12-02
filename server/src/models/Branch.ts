import mongoose, { Schema, Document, Types } from "mongoose";

export interface IBranch extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  pharmacyId: Types.ObjectId;
  name: string;
  code: string;
  address: string;
  city: string;
  phone: string;
  businessHours: string;
  isMain: boolean;
  status: "ACTIVE" | "INACTIVE";
  createdAt: Date;
  updatedAt: Date;
}

const BranchSchema = new Schema<IBranch>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    pharmacyId: { type: Schema.Types.ObjectId, ref: "Pharmacy", required: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, trim: true, uppercase: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, default: "Lahore", trim: true },
    phone: { type: String, required: true, trim: true },
    businessHours: { type: String, default: "08:00 AM – 11:30 PM" },
    isMain: { type: Boolean, default: false },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
  },
  { timestamps: true }
);

BranchSchema.index({ tenantId: 1, code: 1 }, { unique: true });

export const Branch = mongoose.model<IBranch>("Branch", BranchSchema);
