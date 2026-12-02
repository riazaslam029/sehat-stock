import mongoose, { Schema, Document, Types } from "mongoose";

export interface IPrescriptionAudit {
  action: "UPLOADED" | "APPROVED" | "REJECTED";
  actorId: Types.ObjectId;
  actorRole: string;
  actorName: string;
  notes?: string;
  timestamp: Date;
}

export interface IPrescription extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  customerId: Types.ObjectId;
  orderId?: Types.ObjectId;
  fileName: string;
  originalName: string;
  mimeType: string;
  fileSize: number;
  storagePath: string;
  doctorName?: string;
  notes?: string;
  status: "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  reviewedBy?: Types.ObjectId;
  reviewedByName?: string;
  reviewedAt?: Date;
  reviewNotes?: string;
  auditHistory: IPrescriptionAudit[];
  createdAt: Date;
  updatedAt: Date;
}

const PrescriptionSchema = new Schema<IPrescription>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "CustomerOrder" },
    fileName: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    fileSize: { type: Number, required: true },
    storagePath: { type: String, required: true },
    doctorName: { type: String },
    notes: { type: String },
    status: {
      type: String,
      enum: ["PENDING_REVIEW", "APPROVED", "REJECTED"],
      default: "PENDING_REVIEW",
      index: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedByName: { type: String },
    reviewedAt: { type: Date },
    reviewNotes: { type: String },
    auditHistory: [
      {
        action: String,
        actorId: Schema.Types.ObjectId,
        actorRole: String,
        actorName: String,
        notes: String,
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const Prescription = mongoose.model<IPrescription>("Prescription", PrescriptionSchema);
