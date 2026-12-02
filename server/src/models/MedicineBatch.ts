import mongoose, { Schema, Document, Types } from "mongoose";

export interface IMedicineBatch extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  medicineId: Types.ObjectId;
  batchNumber: string;
  manufacturingDate?: Date;
  expiryDate: Date;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  initialQuantity: number;
  supplierId?: Types.ObjectId;
  status: "ACTIVE" | "DEPLETED" | "EXPIRED";
  createdAt: Date;
  updatedAt: Date;
}

const MedicineBatchSchema = new Schema<IMedicineBatch>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true, index: true },
    batchNumber: { type: String, required: true, trim: true, uppercase: true },
    manufacturingDate: { type: Date },
    expiryDate: { type: Date, required: true, index: true },
    purchasePrice: { type: Number, required: true, min: 0 },
    sellingPrice: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 0 },
    initialQuantity: { type: Number, required: true, min: 0 },
    supplierId: { type: Schema.Types.ObjectId, ref: "Supplier" },
    status: { type: String, enum: ["ACTIVE", "DEPLETED", "EXPIRED"], default: "ACTIVE" },
  },
  { timestamps: true }
);

MedicineBatchSchema.index({ tenantId: 1, branchId: 1, batchNumber: 1, medicineId: 1 }, { unique: true });
MedicineBatchSchema.index({ tenantId: 1, medicineId: 1, expiryDate: 1 });

export const MedicineBatch = mongoose.model<IMedicineBatch>("MedicineBatch", MedicineBatchSchema);
