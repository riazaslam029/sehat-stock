import mongoose, { Schema, Document } from "mongoose";

export type RoleName =
  | "PLATFORM_SUPER_ADMIN"
  | "PHARMACY_OWNER"
  | "PHARMACY_ADMIN"
  | "PHARMACY_MANAGER"
  | "PHARMACIST"
  | "CASHIER"
  | "INVENTORY_STAFF"
  | "CUSTOMER";

export const ALL_PERMISSIONS = [
  "POS",
  "INVENTORY",
  "PURCHASES",
  "SALES",
  "RETURNS",
  "REPORTS",
  "CUSTOMERS",
  "SUPPLIERS",
  "STAFF",
  "SETTINGS",
  "PURCHASE_APPROVAL",
  "PRESCRIPTION_REVIEW",
  "ORDERS",
  "AI_TOOLS",
  "PLATFORM_ADMIN",
] as const;

export type PermissionKey = (typeof ALL_PERMISSIONS)[number];

export interface IPermission extends Document {
  key: PermissionKey;
  module: string;
  description: string;
}

const PermissionSchema = new Schema<IPermission>(
  {
    key: { type: String, required: true, unique: true },
    module: { type: String, required: true },
    description: { type: String, required: true },
  },
  { timestamps: true }
);

export const Permission = mongoose.model<IPermission>("Permission", PermissionSchema);

export interface IRole extends Document {
  name: RoleName;
  description: string;
  permissions: PermissionKey[];
  isSystem: boolean;
}

const RoleSchema = new Schema<IRole>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      enum: [
        "PLATFORM_SUPER_ADMIN",
        "PHARMACY_OWNER",
        "PHARMACY_ADMIN",
        "PHARMACY_MANAGER",
        "PHARMACIST",
        "CASHIER",
        "INVENTORY_STAFF",
        "CUSTOMER",
      ],
    },
    description: { type: String, required: true },
    permissions: [{ type: String }],
    isSystem: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Role = mongoose.model<IRole>("Role", RoleSchema);

export const DEFAULT_ROLE_PERMISSIONS: Record<RoleName, PermissionKey[]> = {
  PLATFORM_SUPER_ADMIN: ["PLATFORM_ADMIN"],
  PHARMACY_OWNER: [
    "POS",
    "INVENTORY",
    "PURCHASES",
    "SALES",
    "RETURNS",
    "REPORTS",
    "CUSTOMERS",
    "SUPPLIERS",
    "STAFF",
    "SETTINGS",
    "PURCHASE_APPROVAL",
    "PRESCRIPTION_REVIEW",
    "ORDERS",
    "AI_TOOLS",
  ],
  PHARMACY_ADMIN: [
    "POS",
    "INVENTORY",
    "PURCHASES",
    "SALES",
    "RETURNS",
    "REPORTS",
    "CUSTOMERS",
    "SUPPLIERS",
    "STAFF",
    "SETTINGS",
    "PRESCRIPTION_REVIEW",
    "ORDERS",
    "AI_TOOLS",
  ],
  PHARMACY_MANAGER: [
    "POS",
    "INVENTORY",
    "PURCHASES",
    "SALES",
    "RETURNS",
    "REPORTS",
    "CUSTOMERS",
    "SUPPLIERS",
    "ORDERS",
    "AI_TOOLS",
  ],
  PHARMACIST: ["POS", "INVENTORY", "SALES", "RETURNS", "PRESCRIPTION_REVIEW", "ORDERS", "AI_TOOLS", "CUSTOMERS"],
  CASHIER: ["POS", "SALES", "RETURNS", "CUSTOMERS"],
  INVENTORY_STAFF: ["INVENTORY", "PURCHASES", "SUPPLIERS", "AI_TOOLS"],
  CUSTOMER: [],
};
