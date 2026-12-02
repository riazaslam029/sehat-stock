import mongoose, { Schema, Document, Types } from "mongoose";

export interface IPharmacy extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  name: string;
  slug: string;
  tagline: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  drugLicenseNo: string;
  ntn: string;
  businessHours: string;
  deliveryFee: number;
  freeDeliveryThreshold: number;
  isPublicStorefrontEnabled: boolean;
  chatwootInboxId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PharmacySchema = new Schema<IPharmacy>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    tagline: { type: String, default: "Licensed Community Pharmacy & Clinical Care" },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, default: "Lahore", trim: true },
    drugLicenseNo: { type: String, default: "DSL-LHR-2026-001" },
    ntn: { type: String, default: "0711902-3" },
    businessHours: { type: String, default: "Mon–Sun: 08:00 AM – 11:30 PM (PKT)" },
    deliveryFee: { type: Number, default: 150, min: 0 },
    freeDeliveryThreshold: { type: Number, default: 2500, min: 0 },
    isPublicStorefrontEnabled: { type: Boolean, default: true },
    chatwootInboxId: { type: String },
  },
  { timestamps: true }
);

PharmacySchema.index({ tenantId: 1, slug: 1 }, { unique: true });
PharmacySchema.index({ slug: 1 }, { unique: true });

export const Pharmacy = mongoose.model<IPharmacy>("Pharmacy", PharmacySchema);
