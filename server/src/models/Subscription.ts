import mongoose, { Schema, Document, Types } from "mongoose";

export type PlanCode = "FREE_TRIAL" | "STARTER" | "PROFESSIONAL" | "ENTERPRISE";

export interface ISubscriptionPlan extends Document {
  _id: Types.ObjectId;
  code: PlanCode;
  name: string;
  description: string;
  monthlyPricePkr: number;
  annualPricePkr: number;
  maxBranches: number;
  maxUsers: number;
  trialDays: number;
  features: string[];
  isDemoPricing: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionPlanSchema = new Schema<ISubscriptionPlan>(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      enum: ["FREE_TRIAL", "STARTER", "PROFESSIONAL", "ENTERPRISE"],
    },
    name: { type: String, required: true },
    description: { type: String, required: true },
    monthlyPricePkr: { type: Number, required: true, min: 0 },
    annualPricePkr: { type: Number, required: true, min: 0 },
    maxBranches: { type: Number, required: true, min: 1 },
    maxUsers: { type: Number, required: true, min: 1 },
    trialDays: { type: Number, default: 14 },
    features: [{ type: String }],
    isDemoPricing: { type: Boolean, default: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const SubscriptionPlan = mongoose.model<ISubscriptionPlan>("SubscriptionPlan", SubscriptionPlanSchema);

export interface IBillingRecord {
  invoiceRef: string;
  amountPkr: number;
  billingCycle: "MONTHLY" | "ANNUAL";
  status: "PAID" | "DEMO_TRIAL" | "PENDING";
  billedAt: Date;
  notes?: string;
}

export interface ISubscription extends Document {
  _id: Types.ObjectId;
  tenantId: Types.ObjectId;
  planId: Types.ObjectId;
  planCode: PlanCode;
  billingCycle: "MONTHLY" | "ANNUAL";
  status: "TRIAL" | "ACTIVE" | "PAST_DUE" | "CANCELLED" | "SUSPENDED";
  monthlyRevenuePkr: number;
  trialEndsAt?: Date;
  currentPeriodStart: Date;
  currentPeriodEnd: Date;
  billingHistory: IBillingRecord[];
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionSchema = new Schema<ISubscription>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", required: true, unique: true, index: true },
    planId: { type: Schema.Types.ObjectId, ref: "SubscriptionPlan", required: true },
    planCode: {
      type: String,
      required: true,
      enum: ["FREE_TRIAL", "STARTER", "PROFESSIONAL", "ENTERPRISE"],
    },
    billingCycle: { type: String, enum: ["MONTHLY", "ANNUAL"], default: "MONTHLY" },
    status: {
      type: String,
      enum: ["TRIAL", "ACTIVE", "PAST_DUE", "CANCELLED", "SUSPENDED"],
      default: "TRIAL",
    },
    monthlyRevenuePkr: { type: Number, default: 0 },
    trialEndsAt: { type: Date },
    currentPeriodStart: { type: Date, default: Date.now },
    currentPeriodEnd: { type: Date, required: true },
    billingHistory: [
      {
        invoiceRef: String,
        amountPkr: Number,
        billingCycle: String,
        status: String,
        billedAt: { type: Date, default: Date.now },
        notes: String,
      },
    ],
  },
  { timestamps: true }
);

export const Subscription = mongoose.model<ISubscription>("Subscription", SubscriptionSchema);
