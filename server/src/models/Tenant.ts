import mongoose, { Schema, Document, Types } from "mongoose";

export interface ITenant extends Document {
  _id: Types.ObjectId;
  name: string;
  slug: string;
  status: "TRIAL" | "ACTIVE" | "SUSPENDED";
  ownerUserId?: Types.ObjectId;
  subscriptionId?: Types.ObjectId;
  settings: {
    staffMaxDiscountPercent: number;
    fefoEnabled: boolean;
    currency: string;
    timezone: string;
    receiptDisclaimer: string;
    taxPercent: number;
  };
  createdAt: Date;
  updatedAt: Date;
}

const TenantSchema = new Schema<ITenant>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: ["TRIAL", "ACTIVE", "SUSPENDED"], default: "TRIAL", index: true },
    ownerUserId: { type: Schema.Types.ObjectId, ref: "User" },
    subscriptionId: { type: Schema.Types.ObjectId, ref: "Subscription" },
    settings: {
      staffMaxDiscountPercent: { type: Number, default: 3, min: 0, max: 100 },
      fefoEnabled: { type: Boolean, default: true },
      currency: { type: String, default: "PKR" },
      timezone: { type: String, default: "Asia/Karachi" },
      receiptDisclaimer: {
        type: String,
        default: "Medicines once sold can be returned within 7 days with original invoice & intact seal.",
      },
      taxPercent: { type: Number, default: 0, min: 0, max: 50 },
    },
  },
  { timestamps: true }
);

export const Tenant = mongoose.model<ITenant>("Tenant", TenantSchema);
