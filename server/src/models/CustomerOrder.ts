import mongoose, { Schema, Document, Types } from "mongoose";

export type OrderStatus =
  | "PENDING"
  | "PRESCRIPTION_REVIEW"
  | "ACCEPTED"
  | "PREPARING"
  | "READY_FOR_PICKUP"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED"
  | "REJECTED";

export interface ICustomerOrder extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  customerId: Types.ObjectId;
  orderNumber: string;
  subtotal: number;
  discountAmount: number;
  deliveryCharge: number;
  totalAmount: number;
  fulfillmentType: "PICKUP" | "DELIVERY";
  deliveryAddress?: {
    recipientName: string;
    phone: string;
    street: string;
    city: string;
    landmark?: string;
  };
  paymentMethod: "COD" | "PAY_AT_PHARMACY" | "MANUAL_TRANSFER";
  paymentStatus: "UNPAID" | "PENDING_VERIFICATION" | "PAID";
  paymentReference?: string;
  requiresPrescription: boolean;
  prescriptionId?: Types.ObjectId;
  prescriptionStatus: "NOT_REQUIRED" | "PENDING_REVIEW" | "APPROVED" | "REJECTED";
  status: OrderStatus;
  statusHistory: Array<{
    status: OrderStatus;
    changedBy?: string;
    note?: string;
    timestamp: Date;
  }>;
  customerNotes?: string;
  invoiceId?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const CustomerOrderSchema = new Schema<ICustomerOrder>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: "Customer", required: true, index: true },
    orderNumber: { type: String, required: true, uppercase: true },
    subtotal: { type: Number, required: true, min: 0 },
    discountAmount: { type: Number, default: 0, min: 0 },
    deliveryCharge: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    fulfillmentType: { type: String, enum: ["PICKUP", "DELIVERY"], required: true },
    deliveryAddress: {
      recipientName: String,
      phone: String,
      street: String,
      city: String,
      landmark: String,
    },
    paymentMethod: {
      type: String,
      enum: ["COD", "PAY_AT_PHARMACY", "MANUAL_TRANSFER"],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PENDING_VERIFICATION", "PAID"],
      default: "UNPAID",
    },
    paymentReference: { type: String },
    requiresPrescription: { type: Boolean, default: false },
    prescriptionId: { type: Schema.Types.ObjectId, ref: "Prescription" },
    prescriptionStatus: {
      type: String,
      enum: ["NOT_REQUIRED", "PENDING_REVIEW", "APPROVED", "REJECTED"],
      default: "NOT_REQUIRED",
    },
    status: {
      type: String,
      enum: [
        "PENDING",
        "PRESCRIPTION_REVIEW",
        "ACCEPTED",
        "PREPARING",
        "READY_FOR_PICKUP",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CANCELLED",
        "REJECTED",
      ],
      default: "PENDING",
      index: true,
    },
    statusHistory: [
      {
        status: String,
        changedBy: String,
        note: String,
        timestamp: { type: Date, default: Date.now },
      },
    ],
    customerNotes: { type: String },
    invoiceId: { type: Schema.Types.ObjectId, ref: "Invoice" },
  },
  { timestamps: true }
);

CustomerOrderSchema.index({ tenantId: 1, orderNumber: 1 }, { unique: true });

export const CustomerOrder = mongoose.model<ICustomerOrder>("CustomerOrder", CustomerOrderSchema);

export interface IOrderItem extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  orderId: Types.ObjectId;
  medicineId: Types.ObjectId;
  medicineName: string;
  genericName: string;
  strength: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  requiresPrescription: boolean;
  allocatedBatches: Array<{
    batchId: Types.ObjectId;
    batchNumber: string;
    quantity: number;
  }>;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    orderId: { type: Schema.Types.ObjectId, ref: "CustomerOrder", required: true, index: true },
    medicineId: { type: Schema.Types.ObjectId, ref: "Medicine", required: true },
    medicineName: { type: String, required: true },
    genericName: { type: String, required: true },
    strength: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unitPrice: { type: Number, required: true, min: 0 },
    totalPrice: { type: Number, required: true, min: 0 },
    requiresPrescription: { type: Boolean, default: false },
    allocatedBatches: [
      {
        batchId: Schema.Types.ObjectId,
        batchNumber: String,
        quantity: Number,
      },
    ],
  },
  { timestamps: true }
);

export const OrderItem = mongoose.model<IOrderItem>("OrderItem", OrderItemSchema);

export interface IDelivery extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  branchId: Types.ObjectId;
  orderId: Types.ObjectId;
  riderName: string;
  riderPhone: string;
  status: "ASSIGNED" | "PICKED_UP" | "IN_TRANSIT" | "DELIVERED" | "FAILED";
  dispatchedAt?: Date;
  deliveredAt?: Date;
  notes?: string;
}

const DeliverySchema = new Schema<IDelivery>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    orderId: { type: Schema.Types.ObjectId, ref: "CustomerOrder", required: true, unique: true },
    riderName: { type: String, default: "Pharmacy Rider" },
    riderPhone: { type: String, default: "+92 300 0000000" },
    status: {
      type: String,
      enum: ["ASSIGNED", "PICKED_UP", "IN_TRANSIT", "DELIVERED", "FAILED"],
      default: "ASSIGNED",
    },
    dispatchedAt: { type: Date },
    deliveredAt: { type: Date },
    notes: { type: String },
  },
  { timestamps: true }
);

export const Delivery = mongoose.model<IDelivery>("Delivery", DeliverySchema);
