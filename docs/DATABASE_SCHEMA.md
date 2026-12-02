# Sehat Stock — MongoDB Database Schema (Mongoose)

All pharmacy-owned collections enforce `tenantId` scoping and compound indexes to prevent cross-tenant data leakage and duplicate business keys.

## Core Collections (29 Entities)
1. **Tenants (`tenants`)**: `name`, `slug` (unique), `status` (`TRIAL` | `ACTIVE` | `SUSPENDED`), `ownerUserId`, `subscriptionId`, `settings` (`staffMaxDiscountPercent`, `fefoEnabled`, `currency: PKR`, `timezone: Asia/Karachi`).
2. **Pharmacies (`pharmacies`)**: `tenantId`, `name`, `slug` (unique), `tagline`, `drugLicenseNo`, `ntn`, `businessHours`, `deliveryFee`, `freeDeliveryThreshold`, `chatwootInboxId`.
3. **Branches (`branches`)**: `tenantId`, `pharmacyId`, `name`, `code` (unique per tenant), `address`, `city`, `phone`, `isMain`, `status`.
4. **Roles & Permissions (`roles`, `permissions`)**: 8 system roles (`PLATFORM_SUPER_ADMIN`, `PHARMACY_OWNER`, `PHARMACY_ADMIN`, `PHARMACY_MANAGER`, `PHARMACIST`, `CASHIER`, `INVENTORY_STAFF`, `CUSTOMER`).
5. **Users (`users`)**: Staff & Super Admin accounts with bcrypt `passwordHash`, `tenantId`, `branchId`, `role`, `permissions`, `joiningDate`, reset token fields.
6. **Customers (`customers`)**: Compound unique `{ tenantId, email }`, `phone`, `whatsappOptIn`, `savedBranchId`, `addresses[]`.
7. **SubscriptionPlans & Subscriptions (`subscriptionplans`, `subscriptions`)**: `FREE_TRIAL`, `STARTER`, `PROFESSIONAL`, `ENTERPRISE` with demo PKR monthly/annual pricing and `billingHistory[]`.
8. **Medicines (`medicines`)**: Compound unique `{ tenantId, sku }`, sparse unique `{ tenantId, barcode }`, `brandName`, `genericName`, `category`, `strength`, `dosageForm`, `reorderLevel`, `requiresPrescription`.
9. **MedicineBatches (`medicinebatches`)**: Compound unique `{ tenantId, branchId, batchNumber, medicineId }`, `manufacturingDate`, `expiryDate` (FEFO index), `purchasePrice`, `sellingPrice`, `quantity`, `supplierId`.
10. **Suppliers (`suppliers`)**: Compound unique `{ tenantId, companyName }`, `outstandingBalance`, `paymentHistory[]`.
11. **Purchases & PurchaseItems (`purchases`, `purchaseitems`)**: Compound unique `{ tenantId, referenceNo }`, `DRAFT` | `PENDING` | `RECEIVED` | `CANCELLED`, tax, line batches.
12. **Sales, SaleItems & Invoices (`sales`, `saleitems`, `invoices`)**: Compound unique `{ tenantId, invoiceNo }`, discount authorization audit, returned quantity tracking.
13. **Returns & StockMovements (`returns`, `stockmovements`)**: Compound unique `{ tenantId, returnNumber }`, immutable stock ledger (`PURCHASE`, `SALE`, `RETURN`, `ADJUSTMENT`, `EXPIRED`, `DAMAGE`, `ONLINE_ORDER`).
14. **Prescriptions (`prescriptions`)**: Private `storagePath`, `status` (`PENDING_REVIEW`, `APPROVED`, `REJECTED`), `reviewedBy`, `reviewedAt`, `auditHistory[]`.
15. **CustomerOrders, OrderItems & Deliveries (`customerorders`, `orderitems`, `deliveries`)**: Compound unique `{ tenantId, orderNumber }`, `statusHistory[]`, `allocatedBatches[]`.
16. **Notifications, AuditLogs & RestockAutomations (`notifications`, `auditlogs`, `restockautomations`)**.
17. **Integration Collections (`chatwootcontactmappings`, `chatwootconversationmappings`, `integrationevents`, `supporttickets`)**: `integrationevents` enforces unique `{ provider, eventId }` for webhook idempotency.
