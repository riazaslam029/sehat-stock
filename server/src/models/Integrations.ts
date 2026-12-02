import mongoose, { Schema, Document, Types } from "mongoose";

export interface IChatwootContactMapping extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  customerId: Types.ObjectId;
  chatwootAccountId: string;
  chatwootContactId: string;
  sourceId?: string;
  identifier: string;
  phone?: string;
  email?: string;
}

const ChatwootContactMappingSchema = new Schema<IChatwootContactMapping>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true },
    chatwootAccountId: { type: String, required: true },
    chatwootContactId: { type: String, required: true },
    sourceId: { type: String },
    identifier: { type: String, required: true },
    phone: { type: String },
    email: { type: String },
  },
  { timestamps: true }
);

ChatwootContactMappingSchema.index({ tenantId: 1, customerId: 1 }, { unique: true });

export const ChatwootContactMapping = mongoose.model<IChatwootContactMapping>(
  "ChatwootContactMapping",
  ChatwootContactMappingSchema
);

export interface IChatwootConversationMapping extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId?: Types.ObjectId;
  customerId?: Types.ObjectId;
  orderId?: Types.ObjectId;
  chatwootConversationId: string;
  chatwootInboxId: string;
  channel: "WEB" | "WHATSAPP";
  status: "OPEN" | "RESOLVED" | "PENDING" | "ESCALATED";
  escalatedToHuman: boolean;
  escalationReason?: string;
  lastMessagePreview?: string;
  lastMessageAt?: Date;
}

const ChatwootConversationMappingSchema = new Schema<IChatwootConversationMapping>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "CustomerOrder" },
    chatwootConversationId: { type: String, required: true },
    chatwootInboxId: { type: String, required: true },
    channel: { type: String, enum: ["WEB", "WHATSAPP"], default: "WEB" },
    status: { type: String, enum: ["OPEN", "RESOLVED", "PENDING", "ESCALATED"], default: "OPEN" },
    escalatedToHuman: { type: Boolean, default: false },
    escalationReason: { type: String },
    lastMessagePreview: { type: String },
    lastMessageAt: { type: Date },
  },
  { timestamps: true }
);

ChatwootConversationMappingSchema.index({ tenantId: 1, chatwootConversationId: 1 }, { unique: true });

export const ChatwootConversationMapping = mongoose.model<IChatwootConversationMapping>(
  "ChatwootConversationMapping",
  ChatwootConversationMappingSchema
);

export interface IIntegrationEvent extends Document {
  _id: Types.ObjectId;
  tenantId?: Types.ObjectId;
  provider: "CHATWOOT" | "WAHA" | "N8N";
  eventId: string;
  eventType: string;
  direction: "INBOUND" | "OUTBOUND";
  status: "PROCESSED" | "SKIPPED_DISCONNECTED" | "FAILED" | "DUPLICATE";
  payload?: Record<string, unknown>;
  responseSummary?: string;
  errorMessage?: string;
}

const IntegrationEventSchema = new Schema<IIntegrationEvent>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", index: true },
    provider: { type: String, enum: ["CHATWOOT", "WAHA", "N8N"], required: true },
    eventId: { type: String, required: true },
    eventType: { type: String, required: true },
    direction: { type: String, enum: ["INBOUND", "OUTBOUND"], default: "INBOUND" },
    status: {
      type: String,
      enum: ["PROCESSED", "SKIPPED_DISCONNECTED", "FAILED", "DUPLICATE"],
      default: "PROCESSED",
    },
    payload: { type: Schema.Types.Mixed },
    responseSummary: { type: String },
    errorMessage: { type: String },
  },
  { timestamps: true }
);

IntegrationEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });

export const IntegrationEvent = mongoose.model<IIntegrationEvent>(
  "IntegrationEvent",
  IntegrationEventSchema
);

export interface ISupportTicket extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  customerId: Types.ObjectId;
  orderId?: Types.ObjectId;
  subject: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "OPEN" | "ESCALATED" | "RESOLVED";
  chatwootConversationId?: string;
  messages: Array<{
    senderType: "CUSTOMER" | "STAFF" | "AI";
    senderName: string;
    body: string;
    timestamp: Date;
  }>;
}

const SupportTicketSchema = new Schema<ISupportTicket>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "CustomerOrder" },
    subject: { type: String, required: true },
    priority: { type: String, enum: ["LOW", "MEDIUM", "HIGH", "URGENT"], default: "MEDIUM" },
    status: { type: String, enum: ["OPEN", "ESCALATED", "RESOLVED"], default: "OPEN" },
    chatwootConversationId: { type: String },
    messages: [
      {
        senderType: { type: String, enum: ["CUSTOMER", "STAFF", "AI"], required: true },
        senderName: { type: String, required: true },
        body: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

export const SupportTicket = mongoose.model<ISupportTicket>("SupportTicket", SupportTicketSchema);
