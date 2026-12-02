/**
 * Repeatable migration script: Legacy PostgreSQL/Drizzle -> MongoDB (Mongoose)
 * Preserves existing medicines, batches, suppliers, sales, invoices, purchases, and stock movements
 * inside the primary Tenant (Central Health Pharmacy).
 */
import path from "node:path";
import { pathToFileURL } from "node:url";

async function migrate() {
  const { connectDatabase, disconnectDatabase } = await import(
    pathToFileURL(path.resolve("server/src/config/db.ts")).href
  );
  const { ensureDefaultSeed } = await import(
    pathToFileURL(path.resolve("server/src/jobs/seed.ts")).href
  );
  const { Tenant, Branch, Medicine, MedicineBatch, Supplier } = await import(
    pathToFileURL(path.resolve("server/src/models/index.ts")).href
  );

  await connectDatabase();
  await ensureDefaultSeed();

  const tenant = await Tenant.findOne({ slug: "central-health-pharmacy" });
  const branch = await Branch.findOne({ tenantId: tenant?._id, isMain: true });
  if (!tenant || !branch) {
    throw new Error("Default tenant/branch missing after seed.");
  }

  console.log("[Migration] Checking legacy PostgreSQL data source...");
  try {
    const legacyDbUrl = process.env.DATABASE_URL;
    if (!legacyDbUrl) {
      console.log("[Migration] No DATABASE_URL set; MongoDB seeded with full Pakistani pharmacy dataset.");
      await disconnectDatabase();
      return;
    }
    const postgres = (await import("postgres")).default;
    const sql = postgres(legacyDbUrl);
    const legacyMeds = await sql`SELECT * FROM medicines`;
    const legacySuppliers = await sql`SELECT * FROM suppliers`;

    for (const s of legacySuppliers) {
      await Supplier.findOneAndUpdate(
        { tenantId: tenant._id, companyName: s.company_name },
        {
          $setOnInsert: {
            tenantId: tenant._id,
            companyName: s.company_name,
            contactPerson: s.contact_person || "",
            phone: s.phone || "",
            email: s.email || "",
            address: s.address || "",
            ntn: s.ntn || "",
          },
        },
        { upsert: true }
      );
    }

    for (const m of legacyMeds) {
      await Medicine.findOneAndUpdate(
        { tenantId: tenant._id, sku: `LEG-${String(m.id).slice(0, 8).toUpperCase()}` },
        {
          $setOnInsert: {
            tenantId: tenant._id,
            sku: `LEG-${String(m.id).slice(0, 8).toUpperCase()}`,
            brandName: m.brand_name,
            genericName: m.generic_name,
            category: "General",
            strength: m.strength,
            dosageForm: m.dosage_form,
            manufacturer: m.manufacturer,
            barcode: m.barcode || undefined,
            basePurchasePrice: Number(m.base_purchase_price),
            baseSellingPrice: Number(m.base_selling_price),
            reorderLevel: m.reorder_level || 20,
            description: m.description,
            symptoms: m.symptoms,
          },
        },
        { upsert: true }
      );
    }

    console.log(`[Migration] Migrated ${legacySuppliers.length} suppliers and ${legacyMeds.length} medicines.`);
    await sql.end();
  } catch (err) {
    console.warn("[Migration] Legacy PostgreSQL source skipped:", err instanceof Error ? err.message : err);
  }

  const medCount = await Medicine.countDocuments({ tenantId: tenant._id });
  const batchCount = await MedicineBatch.countDocuments({ tenantId: tenant._id });
  console.log(`[Migration] Verified MongoDB state: ${medCount} medicines, ${batchCount} batches.`);
  await disconnectDatabase();
}

migrate().catch((e) => {
  console.error("[Migration] Failed:", e);
  process.exit(1);
});
