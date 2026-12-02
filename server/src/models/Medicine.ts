import mongoose, { Schema, Document, Types } from "mongoose";

export interface IMedicine extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  sku: string;
  brandName: string;
  genericName: string;
  category: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  barcode?: string;
  basePurchasePrice: number;
  baseSellingPrice: number;
  reorderLevel: number;
  requiresPrescription: boolean;
  description?: string;
  symptoms?: string;
  status: "ACTIVE" | "INACTIVE";
  createdAt: Date;
  updatedAt: Date;
}

const MedicineSchema = new Schema<IMedicine>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    sku: { type: String, required: true, trim: true, uppercase: true },
    brandName: { type: String, required: true, trim: true },
    genericName: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    strength: { type: String, required: true, trim: true },
    dosageForm: { type: String, required: true, trim: true, default: "Tablet" },
    manufacturer: { type: String, required: true, trim: true },
    barcode: { type: String, trim: true },
    basePurchasePrice: { type: Number, required: true, min: 0 },
    baseSellingPrice: { type: Number, required: true, min: 0 },
    reorderLevel: { type: Number, default: 20, min: 0 },
    requiresPrescription: { type: Boolean, default: false },
    description: { type: String },
    symptoms: { type: String },
    status: { type: String, enum: ["ACTIVE", "INACTIVE"], default: "ACTIVE" },
  },
  { timestamps: true }
);

MedicineSchema.index({ tenantId: 1, sku: 1 }, { unique: true });
MedicineSchema.index({ tenantId: 1, barcode: 1 }, { unique: true, sparse: true });
MedicineSchema.index({ tenantId: 1, brandName: 1, genericName: 1 });

export const Medicine = mongoose.model<IMedicine>("Medicine", MedicineSchema);
