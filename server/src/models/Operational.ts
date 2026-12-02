import mongoose, { Schema, Document, Types } from "mongoose";

export interface INotification extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  recipientType: "USER" | "CUSTOMER" | "OWNER";
  recipientId?: Types.ObjectId;
  channel: "IN_APP" | "WHATSAPP" | "EMAIL";
  title: string;
  message: string;
  type: "ORDER" | "PRESCRIPTION" | "LOW_STOCK" | "EXPIRY" | "RESTOCK" | "SYSTEM";
  isRead: boolean;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const NotificationSchema = new Schema<INotification>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    recipientType: { type: String, enum: ["USER", "CUSTOMER", "OWNER"], required: true },
    recipientId: { type: Schema.Types.ObjectId, index: true },
    channel: { type: String, enum: ["IN_APP", "WHATSAPP", "EMAIL"], default: "IN_APP" },
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: {
      type: String,
      enum: ["ORDER", "PRESCRIPTION", "LOW_STOCK", "EXPIRY", "RESTOCK", "SYSTEM"],
      default: "SYSTEM",
    },
    isRead: { type: Boolean, default: false },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

export const Notification = mongoose.model<INotification>("Notification", NotificationSchema);

export interface IAuditLog extends Document {
  _id: Types.ObjectId;
  tenantId?: Types.ObjectId;
  actorType: "USER" | "CUSTOMER" | "SYSTEM" | "AI";
  actorId?: Types.ObjectId;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: Date;
}

const AuditLogSchema = new Schema<IAuditLog>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", index: true },
    actorType: { type: String, enum: ["USER", "CUSTOMER", "SYSTEM", "AI"], required: true },
    actorId: { type: Schema.Types.ObjectId },
    actorRole: { type: String },
    action: { type: String, required: true, index: true },
    resourceType: { type: String, required: true },
    resourceId: { type: String },
    details: { type: Schema.Types.Mixed },
    ipAddress: { type: String },
  },
  { timestamps: true }
);

export const AuditLog = mongoose.model<IAuditLog>("AuditLog", AuditLogSchema);

export interface IRestockAutomation extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  medicineId: Types.ObjectId;
  currentStock: number;
  reorderLevel: number;
  salesVelocity30d: number;
  recommendedOrderQty: number;
  supplierId?: Types.ObjectId;
  status: "DETECTED" | "ANALYZING" | "DRAFT_CREATED" | "PENDING_APPROVAL" | "APPROVED" | "REJECTED" | "COMPLETED";
  reasoning?: string;
  draftPurchaseId?: Types.ObjectId;
  reviewedBy?: Types.ObjectId;
  reviewedAt?: Date;
  n8nExecutionId?: string;
  createdAt: Date;
  updatedAt: Date;
}

const RestockAutomationSchema = new Schema<IRestockAutomation>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true },
    currentStock: { type: Number, required: true },
    reorderLevel: { type: Number, required: true },
    salesVelocity30d: { type: Number, default: 0 },
    recommendedOrderQty: { type: Number, required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: "Supplier" },
    status: {
      type: String,
      enum: ["DETECTED", "ANALYZING", "DRAFT_CREATED", "PENDING_APPROVAL", "APPROVED", "REJECTED", "COMPLETED"],
      default: "PENDING_APPROVAL",
    },
    reasoning: { type: String },
    draftPurchaseId: { type: Schema.Types.ObjectId, ref: "Purchase" },
    reviewedBy: { type: Schema.Types.ObjectId, ref: "User" },
    reviewedAt: { type: Date },
    n8nExecutionId: { type: String },
  },
  { timestamps: true }
);

export const RestockAutomation = mongoose.model<IRestockAutomation>(
  "RestockAutomation",
  RestockAutomationSchema
);
