import mongoose, { Schema, Document, Types } from "mongoose";
import { RoleName, PermissionKey } from "./Role.js";

export interface IUser extends Document {
  _id: Types.ObjectId;
  tenantId?: Types.ObjectId;
  branchId?: Types.ObjectId;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  role: RoleName;
  permissions: PermissionKey[];
  status: "ACTIVE" | "INACTIVE" | "SUSPENDED";
  joiningDate: Date;
  resetTokenHash?: string;
  resetTokenExpiresAt?: Date;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    tenantId: { type: Schema.Types.ObjectId, ref: "Tenant", index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch" },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, default: "+92 300 0000000", trim: true },
    passwordHash: { type: String, required: true },
    role: {
      type: String,
      required: true,
      enum: [
        "PLATFORM_SUPER_ADMIN",
        "PHARMACY_OWNER",
        "PHARMACY_ADMIN",
        "PHARMACY_MANAGER",
        "PHARMACIST",
        "CASHIER",
        "INVENTORY_STAFF",
      ],
    },
    permissions: [{ type: String }],
    status: { type: String, enum: ["ACTIVE", "INACTIVE", "SUSPENDED"], default: "ACTIVE" },
    joiningDate: { type: Date, default: Date.now },
    resetTokenHash: { type: String },
    resetTokenExpiresAt: { type: Date },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

UserSchema.index({ tenantId: 1, role: 1 });

export const User = mongoose.model<IUser>("User", UserSchema);
