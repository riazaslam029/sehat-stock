import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import path from "node:path";
import fs from "node:fs";
import crypto from "node:crypto";
import { env } from "../config/env.js";
import { normalizePkChatId } from "../integrations/waha/wahaService.js";
import { connectDatabase, disconnectDatabase } from "../config/db.js";
import { seedAllData } from "../jobs/seed.js";
import { createApp } from "../app.js";
import { Medicine, MedicineBatch, RestockAutomation, Tenant, CustomerOrder } from "../models/index.js";

const app = createApp();

let ownerToken = "";
let cashierToken = "";
let pharmacistToken = "";
let superAdminToken = "";
let customerToken = "";
let tenant2OwnerToken = "";

describe("Sehat Stock MERN Backend & Business Logic Verification", () => {
  beforeAll(async () => {
    await connectDatabase();
    await seedAllData();

    const login = async (email: string, password: string) => {
      const res = await request(app).post("/api/auth/login").send({ email, password });
      expect(res.status).toBe(200);
      return res.body.token as string;
    };

    ownerToken = await login("owner@sehatstock.pk", "admin123");
    cashierToken = await login("cashier@sehatstock.pk", "staff123");
    pharmacistToken = await login("pharmacist@sehatstock.pk", "demo1234");
    superAdminToken = await login("superadmin@sehatstock.pk", "admin123");
    tenant2OwnerToken = await login("owner@alshifa.pk", "demo1234");

    const custRes = await request(app).post("/api/auth/customer/login").send({
      pharmacySlug: "central-health-pharmacy",
      email: "customer@sehatstock.pk",
      password: "demo1234",
    });
    expect(custRes.status).toBe(200);
    customerToken = custRes.body.token;
  });

  afterAll(async () => {
    await disconnectDatabase();
  });

  it("1. Expired batches cannot be sold at POS", async () => {
    const expiredBatch = await MedicineBatch.findOne({ batchNumber: "PAN-EXP-99" });
    expect(expiredBatch).toBeTruthy();

    const res = await request(app)
      .post("/api/pos/checkout")
      .set("Authorization", `Bearer ${cashierToken}`)
      .send({
        items: [{ medicineId: expiredBatch!.medicineId.toString(), batchId: expiredBatch!._id.toString(), quantity: 1 }],
        paymentMethod: "CASH",
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("EXPIRED_BATCH_BLOCKED");
  });

  it("2. FEFO allocation selects the earliest valid expiry batch first", async () => {
    const panadol = await Medicine.findOne({ sku: "MED-PAN-500" });
    const earlierBatchBefore = await MedicineBatch.findOne({ batchNumber: "PAN-24A" });
    const laterBatchBefore = await MedicineBatch.findOne({ batchNumber: "PAN-25B" });

    const res = await request(app)
      .post("/api/pos/checkout")
      .set("Authorization", `Bearer ${cashierToken}`)
      .send({
        items: [{ medicineId: panadol!._id.toString(), quantity: 2 }],
        paymentMethod: "CASH",
        amountTendered: 100,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.items[0].batchNumber).toBe("PAN-24A");

    const earlierAfter = await MedicineBatch.findById(earlierBatchBefore!._id);
    const laterAfter = await MedicineBatch.findById(laterBatchBefore!._id);
    expect(earlierAfter!.quantity).toBe(earlierBatchBefore!.quantity - 2);
    expect(laterAfter!.quantity).toBe(laterBatchBefore!.quantity);
  });

  it("3. Failed transactions do not partially update inventory (MongoDB ACID rollback)", async () => {
    const risek = await Medicine.findOne({ sku: "MED-RSK-20" });
    const concor = await Medicine.findOne({ sku: "MED-CNC-5" });
    const risekBatchBefore = await MedicineBatch.findOne({ medicineId: risek!._id });

    // Item 1 succeeds (qty 1), Item 2 fails (qty 999 exceeds available stock)
    const res = await request(app)
      .post("/api/pos/checkout")
      .set("Authorization", `Bearer ${cashierToken}`)
      .send({
        items: [
          { medicineId: risek!._id.toString(), quantity: 1 },
          { medicineId: concor!._id.toString(), quantity: 999 },
        ],
        paymentMethod: "CASH",
      });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe("INSUFFICIENT_STOCK");

    const risekBatchAfter = await MedicineBatch.findById(risekBatchBefore!._id);
    expect(risekBatchAfter!.quantity).toBe(risekBatchBefore!.quantity);
  });

  it("4. Cashiers cannot exceed authorized discount limits without Owner password", async () => {
    const risek = await Medicine.findOne({ sku: "MED-RSK-20" });
    const blockedRes = await request(app)
      .post("/api/pos/checkout")
      .set("Authorization", `Bearer ${cashierToken}`)
      .send({
        items: [{ medicineId: risek!._id.toString(), quantity: 1 }],
        discountPercent: 10,
        paymentMethod: "CASH",
      });

    expect(blockedRes.status).toBe(403);
    expect(blockedRes.body.code).toBe("OWNER_AUTH_REQUIRED");

    const approvedRes = await request(app)
      .post("/api/pos/checkout")
      .set("Authorization", `Bearer ${cashierToken}`)
      .send({
        items: [{ medicineId: risek!._id.toString(), quantity: 1 }],
        discountPercent: 10,
        ownerApprovalPassword: "admin123",
        paymentMethod: "CASH",
      });

    expect(approvedRes.status).toBe(201);
    expect(approvedRes.body.data.sale.discountPercent).toBe(10);
  });

  it("5. Staff cannot approve AI restock purchase orders; Owner can", async () => {
    const draft = await RestockAutomation.findOne({ status: "PENDING_APPROVAL" });
    expect(draft).toBeTruthy();

    const cashierAttempt = await request(app)
      .post(`/api/ai/restock/${draft!._id}/approve`)
      .set("Authorization", `Bearer ${cashierToken}`)
      .send({});
    expect(cashierAttempt.status).toBe(403);

    const ownerAttempt = await request(app)
      .post(`/api/ai/restock/${draft!._id}/approve`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ approvedQty: 150 });
    expect(ownerAttempt.status).toBe(200);
    expect(ownerAttempt.body.data.workflow.status).toBe("APPROVED");
    expect(ownerAttempt.body.data.purchaseOrder.referenceNo).toMatch(/^PO-/);
  });

  it("6. Tenant A cannot read Tenant B data (strict tenant isolation)", async () => {
    const tenant1MedsRes = await request(app)
      .get("/api/medicines")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(tenant1MedsRes.status).toBe(200);
    const t1Names = tenant1MedsRes.body.data.map((m: any) => m.brandName);
    expect(t1Names.some((n: string) => n.includes("Al-Shifa Exclusive"))).toBe(false);

    const tenant2MedsRes = await request(app)
      .get("/api/medicines")
      .set("Authorization", `Bearer ${tenant2OwnerToken}`);
    expect(tenant2MedsRes.status).toBe(200);
    expect(tenant2MedsRes.body.data.length).toBe(1);
    expect(tenant2MedsRes.body.data[0].brandName).toContain("Al-Shifa Exclusive");
  });

  it("7. Customers cannot access internal pharmacy or Super Admin APIs", async () => {
    const posRes = await request(app).get("/api/pos/catalog").set("Authorization", `Bearer ${customerToken}`);
    expect(posRes.status).toBe(403);

    const invRes = await request(app).get("/api/inventory/batches").set("Authorization", `Bearer ${customerToken}`);
    expect(invRes.status).toBe(403);

    const saRes = await request(app).get("/api/platform-admin/tenants").set("Authorization", `Bearer ${customerToken}`);
    expect(saRes.status).toBe(403);

    const ownerSaRes = await request(app).get("/api/platform-admin/tenants").set("Authorization", `Bearer ${ownerToken}`);
    expect(ownerSaRes.status).toBe(403);

    const realSaRes = await request(app).get("/api/platform-admin/tenants").set("Authorization", `Bearer ${superAdminToken}`);
    expect(realSaRes.status).toBe(200);
    expect(realSaRes.body.data.length).toBeGreaterThanOrEqual(2);
  });

  it("8. Prescription-only orders remain blocked until pharmacist verification", async () => {
    const aug = await Medicine.findOne({ sku: "MED-AUG-625" });
    const storeRes = await request(app).get("/api/storefront/central-health-pharmacy");
    const branchId = storeRes.body.data.branches[0]._id;

    // Upload a dummy PNG file for prescription
    const tmpRx = path.resolve("tmp-test-rx.png");
    fs.writeFileSync(tmpRx, Buffer.from("89504e470d0a1a0a", "hex"));
    const uploadRes = await request(app)
      .post("/api/customer/prescriptions")
      .set("Authorization", `Bearer ${customerToken}`)
      .field("branchId", branchId)
      .attach("file", tmpRx);
    fs.unlinkSync(tmpRx);

    expect(uploadRes.status).toBe(201);
    const rxId = uploadRes.body.data._id;

    const orderRes = await request(app)
      .post("/api/customer/orders")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({
        branchId,
        items: [{ medicineId: aug!._id.toString(), quantity: 1 }],
        fulfillmentType: "PICKUP",
        paymentMethod: "PAY_AT_PHARMACY",
        prescriptionId: rxId,
      });

    expect(orderRes.status).toBe(201);
    const orderId = orderRes.body.data.order._id;
    expect(orderRes.body.data.order.status).toBe("PRESCRIPTION_REVIEW");

    // Try accepting BEFORE pharmacist approval -> MUST fail with 403
    const blockedAccept = await request(app)
      .patch(`/api/orders/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${pharmacistToken}`)
      .send({ status: "ACCEPTED" });
    expect(blockedAccept.status).toBe(403);
    expect(blockedAccept.body.code).toBe("PRESCRIPTION_NOT_APPROVED");

    // Pharmacist approves prescription
    const rxApprove = await request(app)
      .post(`/api/orders/prescriptions/${rxId}/review`)
      .set("Authorization", `Bearer ${pharmacistToken}`)
      .send({ decision: "APPROVED", reviewNotes: "Valid Rx signed by Dr. Tariq" });
    expect(rxApprove.status).toBe(200);

    // Now pharmacist accepts order -> succeeds and deducts FEFO batch
    const acceptOk = await request(app)
      .patch(`/api/orders/orders/${orderId}/status`)
      .set("Authorization", `Bearer ${pharmacistToken}`)
      .send({ status: "ACCEPTED" });
    expect(acceptOk.status).toBe(200);
    expect(acceptOk.body.data.status).toBe("ACCEPTED");
  });

  it("9. Duplicate Chatwoot & WAHA webhooks are idempotently ignored + medical escalation works", async () => {
    const tenant1 = await Tenant.findOne({ slug: "central-health-pharmacy" });
    const cwPayload = {
      id: "evt-cw-unique-1001",
      event: "message_created",
      content: "What dosage is safe during pregnancy?",
      conversation: { id: 99, status: "open", additional_attributes: { tenantId: tenant1!._id.toString() } },
      inbox: { id: 1, channel_type: "Channel::WebWidget" },
    };

    const first = await request(app).post("/api/integrations/chatwoot/webhook").send(cwPayload);
    expect(first.status).toBe(200);
    expect(first.body.data.status).toBe("PROCESSED");
    expect(first.body.data.escalated).toBe(true);

    const dup = await request(app).post("/api/integrations/chatwoot/webhook").send(cwPayload);
    expect(dup.status).toBe(200);
    expect(dup.body.data.status).toBe("DUPLICATE");

    const wahaPayload = { id: "evt-waha-unique-500", event: "message", payload: { body: "Salam" } };
    const w1 = await request(app).post("/api/integrations/waha/webhook").send(wahaPayload);
    expect(w1.body.data.status).toBe("PROCESSED");
    const w2 = await request(app).post("/api/integrations/waha/webhook").send(wahaPayload);
    expect(w2.body.data.status).toBe("DUPLICATE");
  });

  it("10. Traceable returns restore batch stock and update sale status consistently", async () => {
    const lookupRes = await request(app)
      .get("/api/returns/lookup/INV-2026-080")
      .set("Authorization", `Bearer ${cashierToken}`);
    expect(lookupRes.status).toBe(200);
    const saleItem = lookupRes.body.data.items[0];
    const batchBefore = await MedicineBatch.findById(saleItem.batchId);

    const retRes = await request(app)
      .post("/api/returns")
      .set("Authorization", `Bearer ${cashierToken}`)
      .send({
        invoiceNumber: "INV-2026-080",
        reason: "Unopened seal returned by patient",
        refundMethod: "CASH",
        items: [{ saleItemId: saleItem._id, quantity: 1 }],
      });

    expect(retRes.status).toBe(201);
    expect(retRes.body.data.returnNumber).toMatch(/^RET-/);

    const batchAfter = await MedicineBatch.findById(saleItem.batchId);
    expect(batchAfter!.quantity).toBe(batchBefore!.quantity + 1);
  });

  it("11. Operational AI assistant queries MongoDB cleanly and semantic search blocks Rx symptom recommendation for customers", async () => {
    const aiOp = await request(app)
      .post("/api/ai/assistant")
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ prompt: "Which medicines are low on stock?" });
    expect(aiOp.status).toBe(200);
    expect(aiOp.body.data.toolCalls[0].toolName).toBe("getLowStockMedicines");

    const custSearch = await request(app)
      .post("/api/ai/semantic-search")
      .set("Authorization", `Bearer ${customerToken}`)
      .send({ query: "severe bacterial throat infection tonsillitis" });
    expect(custSearch.status).toBe(200);
    const rxMeds = (custSearch.body.data.results || []).filter((r: any) => r.requiresPrescription);
    expect(rxMeds.length).toBe(0);
  });

  it("12. Chatwoot v4 timestamped webhook HMAC validation accepts valid signatures and rejects forged ones", async () => {
    const prevSecret = env.CHATWOOT_WEBHOOK_SECRET;
    env.CHATWOOT_WEBHOOK_SECRET = "test_cw_webhook_secret_123";
    try {
      const payload = JSON.stringify({
        id: "evt-cw-signed-2001",
        event: "message_created",
        content: "Order status please",
        conversation: { id: 101, status: "open" },
      });
      const ts = "1797533000";
      const validSig = `sha256=${crypto.createHmac("sha256", env.CHATWOOT_WEBHOOK_SECRET).update(`${ts}.${payload}`).digest("hex")}`;

      const rejected = await request(app)
        .post("/api/integrations/chatwoot/webhook")
        .set("Content-Type", "application/json")
        .set("x-chatwoot-timestamp", ts)
        .set("x-chatwoot-signature", "sha256=deadbeef")
        .send(payload);
      expect(rejected.status).toBe(401);

      const accepted = await request(app)
        .post("/api/integrations/chatwoot/webhook")
        .set("Content-Type", "application/json")
        .set("x-chatwoot-timestamp", ts)
        .set("x-chatwoot-signature", validSig)
        .send(payload);
      expect(accepted.status).toBe(200);
      expect(accepted.body.data.status).toBe("PROCESSED");
    } finally {
      env.CHATWOOT_WEBHOOK_SECRET = prevSecret;
    }
  });

  it("13. Customer support AI tool blocks clinical dosage/diagnosis questions and answers safe pharmacy queries", async () => {
    const risky = await request(app)
      .post("/api/integrations/n8n/tools/customer-support-reply")
      .send({ tenantSlug: "central-health-pharmacy", message: "What dosage of Augmentin for a pregnant patient?" });
    expect(risky.status).toBe(200);
    expect(risky.body.data.escalate).toBe(true);
    expect(risky.body.data.source).toBe("CLINICAL_SAFETY_GUARD");

    const safe = await request(app)
      .post("/api/integrations/n8n/tools/customer-support-reply")
      .send({ tenantSlug: "central-health-pharmacy", message: "Do you have Panadol in stock and what are your timings?" });
    expect(safe.status).toBe(200);
    expect(safe.body.data.escalate).toBe(false);
    expect(typeof safe.body.data.reply).toBe("string");
    expect(safe.body.data.reply.length).toBeGreaterThan(20);
  });

  it("14. Staff notification read-all marks unread alerts read and WAHA normalizes Pakistani 03xx numbers", async () => {
    expect(normalizePkChatId("0306-7416280")).toBe("923067416280@c.us");
    expect(normalizePkChatId("+92 300 8451234")).toBe("923008451234@c.us");

    const beforeRes = await request(app)
      .get("/api/pharmacy/notifications")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(beforeRes.status).toBe(200);
    expect((beforeRes.body.data || []).length).toBeGreaterThan(0);

    const markRes = await request(app)
      .patch("/api/pharmacy/notifications/read-all")
      .set("Authorization", `Bearer ${ownerToken}`);
    expect(markRes.status).toBe(200);

    const afterRes = await request(app)
      .get("/api/pharmacy/notifications")
      .set("Authorization", `Bearer ${ownerToken}`);
    const stillUnread = (afterRes.body.data || []).filter((n: any) => !n.isRead);
    expect(stillUnread.length).toBe(0);
  });
});
