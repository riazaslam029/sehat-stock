import bcrypt from "bcryptjs";
import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env.js";
import {
  ALL_PERMISSIONS,
  DEFAULT_ROLE_PERMISSIONS,
  Permission,
  Role,
  RoleName,
  SubscriptionPlan,
  Tenant,
  Pharmacy,
  Branch,
  User,
  Customer,
  Subscription,
  Medicine,
  MedicineBatch,
  Supplier,
  Purchase,
  PurchaseItem,
  Sale,
  SaleItem,
  Invoice,
  StockMovement,
  RestockAutomation,
  CustomerOrder,
  OrderItem,
  Prescription,
  Notification,
} from "../models/index.js";

export async function ensureDefaultSeed(): Promise<void> {
  const existingPlans = await SubscriptionPlan.countDocuments();
  if (existingPlans > 0) return;

  await seedAllData();
}

export async function seedAllData(): Promise<void> {
  console.log("[Seed] Seeding Sehat Stock MERN SaaS database...");

  // 1. Permissions & Roles
  for (const key of ALL_PERMISSIONS) {
    await Permission.updateOne(
      { key },
      { $setOnInsert: { key, module: key.split("_")[0], description: `Access to ${key}` } },
      { upsert: true }
    );
  }

  for (const [roleName, perms] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
    await Role.updateOne(
      { name: roleName as RoleName },
      {
        $setOnInsert: {
          name: roleName as RoleName,
          description: `System role ${roleName}`,
          permissions: perms,
          isSystem: true,
        },
      },
      { upsert: true }
    );
  }

  // 2. Subscription Plans (Demo PKR Pricing)
  const plansData = [
    {
      code: "FREE_TRIAL" as const,
      name: "Free Trial",
      description: "14-day evaluation trial for single-branch pharmacies (Demo pricing)",
      monthlyPricePkr: 0,
      annualPricePkr: 0,
      maxBranches: 1,
      maxUsers: 3,
      trialDays: 14,
      features: ["1 Branch", "Up to 3 Staff", "Core POS & FEFO", "Essential Reports"],
      isDemoPricing: true,
    },
    {
      code: "STARTER" as const,
      name: "Starter",
      description: "Single-branch pharmacy POS & batch inventory (Demo pricing)",
      monthlyPricePkr: 4500,
      annualPricePkr: 45000,
      maxBranches: 1,
      maxUsers: 5,
      trialDays: 0,
      features: ["1 Pharmacy Branch", "POS Terminal & Thermal Receipt", "FEFO Batch Inventory", "Essential Reports"],
      isDemoPricing: true,
    },
    {
      code: "PROFESSIONAL" as const,
      name: "Professional",
      description: "Growing pharmacy with AI assistant, Customer Storefront & WhatsApp support (Demo pricing)",
      monthlyPricePkr: 11500,
      annualPricePkr: 115000,
      maxBranches: 3,
      maxUsers: 15,
      trialDays: 0,
      features: [
        "Up to 3 Branches",
        "Customer Storefront & Rx Portal",
        "AI Semantic Search & Restock",
        "Chatwoot + WAHA WhatsApp Inbox",
      ],
      isDemoPricing: true,
    },
    {
      code: "ENTERPRISE" as const,
      name: "Enterprise",
      description: "Multi-branch pharmacy chains with n8n automation & priority support (Demo pricing)",
      monthlyPricePkr: 24000,
      annualPricePkr: 240000,
      maxBranches: 25,
      maxUsers: 100,
      trialDays: 0,
      features: [
        "Unlimited / Multi-Branch Sync",
        "Advanced RBAC & Audit Logs",
        "Full n8n AI & Restock Workflows",
        "Dedicated WhatsApp & Priority SLA",
      ],
      isDemoPricing: true,
    },
  ];

  const plansByCode: Record<string, any> = {};
  for (const p of plansData) {
    const doc = await SubscriptionPlan.findOneAndUpdate(
      { code: p.code },
      { $setOnInsert: p },
      { upsert: true, new: true }
    );
    plansByCode[p.code] = doc;
  }

  const demoPass = await bcrypt.hash("demo1234", 10);
  const adminPass = await bcrypt.hash("admin123", 10);
  const staffPass = await bcrypt.hash("staff123", 10);

  // 3. Platform Super Admin
  await User.findOneAndUpdate(
    { email: "superadmin@sehatstock.pk" },
    {
      $setOnInsert: {
        name: "Riaz Aslam (Platform Super Admin)",
        email: "superadmin@sehatstock.pk",
        phone: "+92 300 9990001",
        passwordHash: adminPass,
        role: "PLATFORM_SUPER_ADMIN",
        permissions: DEFAULT_ROLE_PERMISSIONS.PLATFORM_SUPER_ADMIN,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  // 4. Tenant #1: Central Health Pharmacy (Primary Demo Tenant)
  let tenant1 = await Tenant.findOne({ slug: "central-health-pharmacy" });
  if (!tenant1) {
    tenant1 = await Tenant.create({
      name: "Central Health Pharmacy",
      slug: "central-health-pharmacy",
      status: "ACTIVE",
      settings: {
        staffMaxDiscountPercent: 3,
        fefoEnabled: true,
        currency: "PKR",
        timezone: "Asia/Karachi",
        receiptDisclaimer: "Medicines once sold can be returned within 7 days with original invoice.",
        taxPercent: 0,
      },
    });
  }

  const pharmacy1 = await Pharmacy.findOneAndUpdate(
    { slug: "central-health-pharmacy" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        name: "Central Health Pharmacy",
        slug: "central-health-pharmacy",
        tagline: "DRAP-Compliant Community Pharmacy & Clinical Care",
        email: "care@centralhealth.pk",
        phone: "+92 42 35781234",
        address: "Shop 14-16, Commercial Avenue, DHA Phase 5, Lahore",
        city: "Lahore",
        drugLicenseNo: "DSL-LHR-2026-4412",
        ntn: "0711902-3",
        businessHours: "Mon–Sun: 08:00 AM – 11:59 PM (PKT)",
        deliveryFee: 150,
        freeDeliveryThreshold: 2500,
        isPublicStorefrontEnabled: true,
      },
    },
    { upsert: true, new: true }
  );

  const sub1 = await Subscription.findOneAndUpdate(
    { tenantId: tenant1._id },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        planId: plansByCode.ENTERPRISE._id,
        planCode: "ENTERPRISE",
        billingCycle: "MONTHLY",
        status: "ACTIVE",
        monthlyRevenuePkr: plansByCode.ENTERPRISE.monthlyPricePkr,
        currentPeriodStart: new Date(),
        currentPeriodEnd: new Date(Date.now() + 30 * 86400000),
        billingHistory: [
          {
            invoiceRef: "SUB-2026-0001",
            amountPkr: plansByCode.ENTERPRISE.monthlyPricePkr,
            billingCycle: "MONTHLY",
            status: "PAID",
            billedAt: new Date(),
            notes: "Enterprise SaaS Demo Subscription",
          },
        ],
      },
    },
    { upsert: true, new: true }
  );

  // Branches for Tenant 1
  const branchMain = await Branch.findOneAndUpdate(
    { tenantId: tenant1._id, code: "LHR-MAIN" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        pharmacyId: pharmacy1._id,
        name: "Lahore Main (DHA Phase 5)",
        code: "LHR-MAIN",
        address: "Shop 14-16, Commercial Avenue, DHA Phase 5, Lahore",
        city: "Lahore",
        phone: "+92 300 1234567",
        isMain: true,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  const branchGulberg = await Branch.findOneAndUpdate(
    { tenantId: tenant1._id, code: "LHR-GLB" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        pharmacyId: pharmacy1._id,
        name: "Gulberg III Express",
        code: "LHR-GLB",
        address: "88-C, Main Boulevard Gulberg III, Lahore",
        city: "Lahore",
        phone: "+92 301 7654321",
        isMain: false,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  // Staff for Tenant 1
  const ownerUser = await User.findOneAndUpdate(
    { email: "owner@sehatstock.pk" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        branchId: branchMain._id,
        name: "Dr. Hamza Malik",
        email: "owner@sehatstock.pk",
        phone: "+92 300 1112233",
        passwordHash: adminPass,
        role: "PHARMACY_OWNER",
        permissions: DEFAULT_ROLE_PERMISSIONS.PHARMACY_OWNER,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  await Tenant.updateOne(
    { _id: tenant1._id },
    { $set: { ownerUserId: ownerUser._id, subscriptionId: sub1._id } }
  );

  const pharmacistUser = await User.findOneAndUpdate(
    { email: "pharmacist@sehatstock.pk" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        branchId: branchMain._id,
        name: "Dr. Ayesha Tariq",
        email: "pharmacist@sehatstock.pk",
        phone: "+92 321 4455112",
        passwordHash: demoPass,
        role: "PHARMACIST",
        permissions: DEFAULT_ROLE_PERMISSIONS.PHARMACIST,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  const cashierUser = await User.findOneAndUpdate(
    { email: "cashier@sehatstock.pk" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        branchId: branchMain._id,
        name: "Bilal Ahmed",
        email: "cashier@sehatstock.pk",
        phone: "+92 333 9876543",
        passwordHash: staffPass,
        role: "CASHIER",
        permissions: DEFAULT_ROLE_PERMISSIONS.CASHIER,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  await User.findOneAndUpdate(
    { email: "manager@sehatstock.pk" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        branchId: branchGulberg._id,
        name: "Usman Raza",
        email: "manager@sehatstock.pk",
        phone: "+92 302 5544332",
        passwordHash: demoPass,
        role: "PHARMACY_MANAGER",
        permissions: DEFAULT_ROLE_PERMISSIONS.PHARMACY_MANAGER,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  await User.findOneAndUpdate(
    { email: "inventory@sehatstock.pk" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        branchId: branchMain._id,
        name: "Sana Khalid",
        email: "inventory@sehatstock.pk",
        phone: "+92 345 1122990",
        passwordHash: demoPass,
        role: "INVENTORY_STAFF",
        permissions: DEFAULT_ROLE_PERMISSIONS.INVENTORY_STAFF,
        status: "ACTIVE",
      },
    },
    { upsert: true, new: true }
  );

  // Customer for Tenant 1
  const demoCustomer = await Customer.findOneAndUpdate(
    { tenantId: tenant1._id, email: "customer@sehatstock.pk" },
    {
      $setOnInsert: {
        tenantId: tenant1._id,
        name: "Mohammad Usman",
        email: "customer@sehatstock.pk",
        phone: "+92 321 4455667",
        passwordHash: demoPass,
        isVerified: true,
        whatsappOptIn: true,
        savedBranchId: branchMain._id,
        addresses: [
          {
            label: "Home",
            recipientName: "Mohammad Usman",
            phone: "+92 321 4455667",
            street: "House 42-B, Street 7, Cavalry Ground",
            city: "Lahore",
            landmark: "Near Park Lane Mosque",
            isDefault: true,
          },
        ],
      },
    },
    { upsert: true, new: true }
  );

  // Suppliers for Tenant 1
  const supplierDefs = [
    {
      companyName: "GlaxoSmithKline Pakistan (GSK)",
      contactPerson: "Tariq Mehmood",
      phone: "+92 21 111 475 757",
      email: "orders@gsk.com.pk",
      address: "Dockyard Road, West Wharf",
      city: "Karachi",
      ntn: "0711902-3",
      outstandingBalance: 14750,
    },
    {
      companyName: "Getz Pharma Pakistan",
      contactPerson: "Nabeel Raza",
      phone: "+92 21 386 211 11",
      email: "distribution@getzpharma.com",
      address: "29-30/27, K.I.A",
      city: "Karachi",
      ntn: "1428905-1",
      outstandingBalance: 14400,
    },
    {
      companyName: "Abbott Laboratories Pakistan",
      contactPerson: "Kamran Siddiqui",
      phone: "+92 21 350 697 46",
      email: "pk.orders@abbott.com",
      address: "Landhi Industrial Area",
      city: "Karachi",
      ntn: "0710123-5",
      outstandingBalance: 0,
    },
    {
      companyName: "The Searle Company Limited",
      contactPerson: "Zubair Hashmi",
      phone: "+92 21 350 546 96",
      email: "sales@searlecompany.com",
      address: "F-208, SITE",
      city: "Karachi",
      ntn: "0658493-8",
      outstandingBalance: 0,
    },
  ];

  const supMap: Record<string, any> = {};
  for (const s of supplierDefs) {
    const doc = await Supplier.findOneAndUpdate(
      { tenantId: tenant1._id, companyName: s.companyName },
      { $setOnInsert: { tenantId: tenant1._id, ...s } },
      { upsert: true, new: true }
    );
    supMap[s.companyName] = doc;
  }

  // Medicines for Tenant 1
  const medDefs = [
    {
      sku: "MED-PAN-500",
      brandName: "Panadol 500mg",
      genericName: "Paracetamol",
      category: "Pain Relief",
      strength: "500mg",
      dosageForm: "Tablet",
      manufacturer: "GlaxoSmithKline (GSK)",
      barcode: "8964000120012",
      basePurchasePrice: 28,
      baseSellingPrice: 35,
      reorderLevel: 50,
      requiresPrescription: false,
      description: "Fast relief of fever, headache, body ache, and toothache.",
      symptoms: "fever;headache;body pain;joint pain;mild ache;temperature",
    },
    {
      sku: "MED-AUG-625",
      brandName: "Augmentin 625mg",
      genericName: "Amoxicillin + Clavulanic Acid",
      category: "Antibiotic",
      strength: "625mg",
      dosageForm: "Tablet",
      manufacturer: "GlaxoSmithKline (GSK)",
      barcode: "8964000120029",
      basePurchasePrice: 295,
      baseSellingPrice: 360,
      reorderLevel: 25,
      requiresPrescription: true,
      description: "Broad-spectrum antibiotic for respiratory, ENT, urinary, and dental infections.",
      symptoms: "throat infection;bacterial infection;tonsillitis;ear pain;sinusitis",
    },
    {
      sku: "MED-RSK-20",
      brandName: "Risek 20mg",
      genericName: "Omeprazole",
      category: "Gastro",
      strength: "20mg",
      dosageForm: "Capsule",
      manufacturer: "Getz Pharma",
      barcode: "8964000120036",
      basePurchasePrice: 240,
      baseSellingPrice: 310,
      reorderLevel: 30,
      requiresPrescription: false,
      description: "Proton pump inhibitor (PPI) for gastric acidity, GERD, and heartburn.",
      symptoms: "heartburn;stomach acidity;gerd;burning chest;gastric ulcer;indigestion",
    },
    {
      sku: "MED-BRF-400",
      brandName: "Brufen 400mg",
      genericName: "Ibuprofen",
      category: "Pain Relief",
      strength: "400mg",
      dosageForm: "Tablet",
      manufacturer: "Abbott Laboratories",
      barcode: "8964000120043",
      basePurchasePrice: 115,
      baseSellingPrice: 155,
      reorderLevel: 40,
      requiresPrescription: false,
      description: "NSAID for inflammation, muscular strain, dental pain, and arthritis.",
      symptoms: "swelling;inflammation;severe pain;muscle ache;back pain;sprain",
    },
    {
      sku: "MED-SFT-10",
      brandName: "Softin 10mg",
      genericName: "Loratadine",
      category: "Respiratory",
      strength: "10mg",
      dosageForm: "Tablet",
      manufacturer: "The Searle Company",
      barcode: "8964000120050",
      basePurchasePrice: 90,
      baseSellingPrice: 130,
      reorderLevel: 20,
      requiresPrescription: false,
      description: "Non-drowsy 24-hour antihistamine for sneezing, allergic rhinitis, and hives.",
      symptoms: "allergy;sneezing;runny nose;watery eyes;itching;hives",
    },
    {
      sku: "MED-DSP-300",
      brandName: "Disprin 300mg",
      genericName: "Aspirin",
      category: "Pain Relief",
      strength: "300mg",
      dosageForm: "Soluble Tablet",
      manufacturer: "Reckitt Benckiser",
      barcode: "8964000120067",
      basePurchasePrice: 21,
      baseSellingPrice: 30,
      reorderLevel: 60,
      requiresPrescription: false,
      description: "Fast-acting soluble analgesic for migraine and headache.",
      symptoms: "headache;migraine;pain;fever",
    },
    {
      sku: "MED-FLG-400",
      brandName: "Flagyl 400mg",
      genericName: "Metronidazole",
      category: "Antibiotic",
      strength: "400mg",
      dosageForm: "Tablet",
      manufacturer: "Sanofi-Aventis",
      barcode: "8964000120074",
      basePurchasePrice: 45,
      baseSellingPrice: 65,
      reorderLevel: 35,
      requiresPrescription: true,
      description: "Antiprotozoal and antibacterial for amoebiasis and dental infections.",
      symptoms: "diarrhea;stomach cramps;loose motions;food poisoning",
    },
    {
      sku: "MED-GLC-500",
      brandName: "Glucophage 500mg",
      genericName: "Metformin HCl",
      category: "Diabetes",
      strength: "500mg",
      dosageForm: "Tablet",
      manufacturer: "Merck / OBS",
      barcode: "8964000120104",
      basePurchasePrice: 110,
      baseSellingPrice: 148,
      reorderLevel: 40,
      requiresPrescription: true,
      description: "First-line oral antihyperglycemic for Type 2 Diabetes control.",
      symptoms: "diabetes;high blood sugar;glucose control",
    },
    {
      sku: "MED-CNC-5",
      brandName: "Concor 5mg",
      genericName: "Bisoprolol",
      category: "Cardiac",
      strength: "5mg",
      dosageForm: "Tablet",
      manufacturer: "Merck Pakistan",
      barcode: "8964000120111",
      basePurchasePrice: 185,
      baseSellingPrice: 245,
      reorderLevel: 25,
      requiresPrescription: true,
      description: "Cardioselective beta-blocker for hypertension and cardiac support.",
      symptoms: "blood pressure;hypertension;cardiac",
    },
    {
      sku: "MED-VEN-100",
      brandName: "Ventolin Inhaler",
      genericName: "Salbutamol",
      category: "Respiratory",
      strength: "100mcg",
      dosageForm: "Inhaler",
      manufacturer: "GlaxoSmithKline (GSK)",
      barcode: "8964000120098",
      basePurchasePrice: 320,
      baseSellingPrice: 395,
      reorderLevel: 15,
      requiresPrescription: true,
      description: "Bronchodilator inhaler for rapid relief of bronchospasm and asthma.",
      symptoms: "asthma;wheezing;shortness of breath;chest tightness",
    },
  ];

  const medMap: Record<string, any> = {};
  for (const m of medDefs) {
    const doc = await Medicine.findOneAndUpdate(
      { tenantId: tenant1._id, sku: m.sku },
      { $setOnInsert: { tenantId: tenant1._id, ...m } },
      { upsert: true, new: true }
    );
    medMap[m.sku] = doc;
  }

  // Batches (FEFO + Near Expiry + Expired guard test batch + Low Stock)
  const gskId = supMap["GlaxoSmithKline Pakistan (GSK)"]._id;
  const getzId = supMap["Getz Pharma Pakistan"]._id;
  const abbottId = supMap["Abbott Laboratories Pakistan"]._id;
  const searleId = supMap["The Searle Company Limited"]._id;

  const now = new Date();
  const addDays = (d: number) => new Date(now.getTime() + d * 86400000);

  const batchDefs = [
    // Panadol has 2 valid batches (FEFO tests earlier expiry first!) + 1 low stock total (12 units <= 50 reorder)
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-PAN-500"]._id,
      batchNumber: "PAN-24A",
      manufacturingDate: addDays(-200),
      expiryDate: addDays(120),
      purchasePrice: 28,
      sellingPrice: 35,
      quantity: 5,
      initialQuantity: 50,
      supplierId: gskId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-PAN-500"]._id,
      batchNumber: "PAN-25B",
      manufacturingDate: addDays(-60),
      expiryDate: addDays(360),
      purchasePrice: 28,
      sellingPrice: 35,
      quantity: 7,
      initialQuantity: 40,
      supplierId: gskId,
    },
    // Expired batch that MUST NEVER be sold at POS
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-PAN-500"]._id,
      batchNumber: "PAN-EXP-99",
      manufacturingDate: addDays(-700),
      expiryDate: addDays(-15),
      purchasePrice: 25,
      sellingPrice: 32,
      quantity: 20,
      initialQuantity: 20,
      supplierId: gskId,
      status: "EXPIRED" as const,
    },
    // Augmentin: low stock (8) + near expiry (22 days)
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-AUG-625"]._id,
      batchNumber: "AUG-24C",
      manufacturingDate: addDays(-300),
      expiryDate: addDays(22),
      purchasePrice: 295,
      sellingPrice: 360,
      quantity: 8,
      initialQuantity: 40,
      supplierId: gskId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-RSK-20"]._id,
      batchNumber: "RSK-25B",
      manufacturingDate: addDays(-90),
      expiryDate: addDays(420),
      purchasePrice: 240,
      sellingPrice: 310,
      quantity: 160,
      initialQuantity: 160,
      supplierId: getzId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-BRF-400"]._id,
      batchNumber: "BRF-25A",
      manufacturingDate: addDays(-100),
      expiryDate: addDays(330),
      purchasePrice: 115,
      sellingPrice: 155,
      quantity: 210,
      initialQuantity: 210,
      supplierId: abbottId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-SFT-10"]._id,
      batchNumber: "SFT-24D",
      manufacturingDate: addDays(-280),
      expiryDate: addDays(18),
      purchasePrice: 90,
      sellingPrice: 130,
      quantity: 14,
      initialQuantity: 50,
      supplierId: searleId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-DSP-300"]._id,
      batchNumber: "DSP-25C",
      manufacturingDate: addDays(-60),
      expiryDate: addDays(500),
      purchasePrice: 21,
      sellingPrice: 30,
      quantity: 320,
      initialQuantity: 320,
      supplierId: gskId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-FLG-400"]._id,
      batchNumber: "FLG-25A",
      manufacturingDate: addDays(-120),
      expiryDate: addDays(290),
      purchasePrice: 45,
      sellingPrice: 65,
      quantity: 95,
      initialQuantity: 95,
      supplierId: searleId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-GLC-500"]._id,
      batchNumber: "GLC-25H",
      manufacturingDate: addDays(-80),
      expiryDate: addDays(460),
      purchasePrice: 110,
      sellingPrice: 148,
      quantity: 240,
      initialQuantity: 240,
      supplierId: getzId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-CNC-5"]._id,
      batchNumber: "CNC-25K",
      manufacturingDate: addDays(-150),
      expiryDate: addDays(240),
      purchasePrice: 185,
      sellingPrice: 245,
      quantity: 9,
      initialQuantity: 30,
      supplierId: getzId,
    },
    {
      branchId: branchMain._id,
      medicineId: medMap["MED-VEN-100"]._id,
      batchNumber: "VEN-24K",
      manufacturingDate: addDays(-90),
      expiryDate: addDays(310),
      purchasePrice: 320,
      sellingPrice: 395,
      quantity: 18,
      initialQuantity: 30,
      supplierId: gskId,
    },
  ];

  const batchDocs: Record<string, any> = {};
  for (const b of batchDefs) {
    const doc = await MedicineBatch.findOneAndUpdate(
      { tenantId: tenant1._id, branchId: b.branchId, medicineId: b.medicineId, batchNumber: b.batchNumber },
      { $setOnInsert: { tenantId: tenant1._id, ...b } },
      { upsert: true, new: true }
    );
    batchDocs[b.batchNumber] = doc;
  }

  // Demo Sale INV-2026-080 for Traceable Return Demo
  const existingInv = await Invoice.findOne({ tenantId: tenant1._id, invoiceNumber: "INV-2026-080" });
  if (!existingInv) {
    const augMed = medMap["MED-AUG-625"];
    const augBatch = batchDocs["AUG-24C"];
    const sale = await Sale.create({
      tenantId: tenant1._id,
      branchId: branchMain._id,
      invoiceNo: "INV-2026-080",
      cashierId: cashierUser._id,
      customerId: demoCustomer._id,
      customerName: "Mohammad Usman",
      customerPhone: "+92 321 4455667",
      subtotal: 1800,
      discountPercent: 0,
      discountAmount: 0,
      totalAmount: 1800,
      paymentMethod: "CASH",
      amountTendered: 2000,
      changeDue: 200,
      rxVerified: true,
      status: "COMPLETED",
    });

    await SaleItem.create({
      tenantId: tenant1._id,
      saleId: sale._id,
      medicineId: augMed._id,
      batchId: augBatch._id,
      batchNumber: augBatch.batchNumber,
      medicineName: augMed.brandName,
      quantity: 5,
      unitPrice: 360,
      totalPrice: 1800,
      returnedQuantity: 0,
    });

    await Invoice.create({
      tenantId: tenant1._id,
      branchId: branchMain._id,
      invoiceNumber: "INV-2026-080",
      saleId: sale._id,
      customerName: "Mohammad Usman",
      customerPhone: "+92 321 4455667",
      subtotal: 1800,
      discountAmount: 0,
      taxAmount: 0,
      netAmount: 1800,
      paymentMethod: "CASH",
    });

    await StockMovement.create({
      tenantId: tenant1._id,
      branchId: branchMain._id,
      medicineId: augMed._id,
      batchId: augBatch._id,
      movementType: "SALE",
      quantity: -5,
      balanceAfter: augBatch.quantity,
      referenceId: "INV-2026-080",
      referenceType: "SALE_INVOICE",
      notes: "Seeded POS sale for return demonstration",
      createdBy: cashierUser._id,
    });
  }

  // Seed Purchase Order
  const existingPo = await Purchase.findOne({ tenantId: tenant1._id, referenceNo: "PO-2026-8841" });
  if (!existingPo) {
    const po = await Purchase.create({
      tenantId: tenant1._id,
      branchId: branchMain._id,
      referenceNo: "PO-2026-8841",
      invoiceReference: "GSK-INV-9021",
      supplierId: gskId,
      status: "PENDING",
      subtotal: 5600,
      taxAmount: 0,
      totalAmount: 5600,
      notes: "Scheduled replenishment for Panadol 500mg",
      createdBy: ownerUser._id,
    });
    await PurchaseItem.create({
      tenantId: tenant1._id,
      purchaseId: po._id,
      medicineId: medMap["MED-PAN-500"]._id,
      batchNumber: "PAN-26N",
      expiryDate: addDays(540),
      quantity: 200,
      unitPrice: 28,
      taxAmount: 0,
      totalPrice: 5600,
    });
  }

  // Seed Restock Automations
  const existingAuto = await RestockAutomation.countDocuments({ tenantId: tenant1._id });
  if (existingAuto === 0) {
    await RestockAutomation.create([
      {
        tenantId: tenant1._id,
        branchId: branchMain._id,
        medicineId: medMap["MED-PAN-500"]._id,
        currentStock: 12,
        reorderLevel: 50,
        salesVelocity30d: 260,
        recommendedOrderQty: 200,
        supplierId: gskId,
        status: "PENDING_APPROVAL",
        reasoning:
          "Unreserved stock (12 units) is below safety threshold (50). 30-day counter velocity is 260 units (~8.7/day). Recommend 200-unit PO from GSK Pakistan.",
      },
      {
        tenantId: tenant1._id,
        branchId: branchMain._id,
        medicineId: medMap["MED-AUG-625"]._id,
        currentStock: 8,
        reorderLevel: 25,
        salesVelocity30d: 65,
        recommendedOrderQty: 50,
        supplierId: gskId,
        status: "PENDING_APPROVAL",
        reasoning:
          "Only 8 units remain and active batch AUG-24C expires in 22 days. Recommend 50 packs replenishment.",
      },
    ]);
  }

  // Seed Customer Online Order
  const existingOrd = await CustomerOrder.findOne({ tenantId: tenant1._id, orderNumber: "ORD-2026-1001" });
  if (!existingOrd) {
    const order = await CustomerOrder.create({
      tenantId: tenant1._id,
      branchId: branchMain._id,
      customerId: demoCustomer._id,
      orderNumber: "ORD-2026-1001",
      subtotal: 465,
      discountAmount: 0,
      deliveryCharge: 150,
      totalAmount: 615,
      fulfillmentType: "DELIVERY",
      deliveryAddress: {
        recipientName: "Mohammad Usman",
        phone: "+92 321 4455667",
        street: "House 42-B, Street 7, Cavalry Ground",
        city: "Lahore",
      },
      paymentMethod: "COD",
      paymentStatus: "UNPAID",
      requiresPrescription: false,
      prescriptionStatus: "NOT_REQUIRED",
      status: "PREPARING",
      statusHistory: [
        { status: "PENDING", changedBy: "Customer", note: "Order placed online", timestamp: addDays(-1) },
        { status: "ACCEPTED", changedBy: pharmacistUser.name, note: "Accepted at DHA Phase 5 branch", timestamp: addDays(-1) },
        { status: "PREPARING", changedBy: pharmacistUser.name, note: "Packing OTC medicines", timestamp: new Date() },
      ],
    });
    await OrderItem.create([
      {
        tenantId: tenant1._id,
        orderId: order._id,
        medicineId: medMap["MED-RSK-20"]._id,
        medicineName: "Risek 20mg",
        genericName: "Omeprazole",
        strength: "20mg",
        quantity: 1,
        unitPrice: 310,
        totalPrice: 310,
        requiresPrescription: false,
      },
      {
        tenantId: tenant1._id,
        orderId: order._id,
        medicineId: medMap["MED-BRF-400"]._id,
        medicineName: "Brufen 400mg",
        genericName: "Ibuprofen",
        strength: "400mg",
        quantity: 1,
        unitPrice: 155,
        totalPrice: 155,
        requiresPrescription: false,
      },
    ]);

    await Notification.create({
      tenantId: tenant1._id,
      recipientType: "OWNER",
      recipientId: ownerUser._id,
      channel: "IN_APP",
      title: "Low Stock & Near-Expiry Alert",
      message: "Panadol 500mg (12 left) and Augmentin 625mg (expiring in 22 days) need attention.",
      type: "LOW_STOCK",
    });
  }

  // Seed Pending Prescription-Required Customer Order for Pharmacist Review Demo
  const existingRxOrd = await CustomerOrder.findOne({ tenantId: tenant1._id, orderNumber: "ORD-2026-1002" });
  if (!existingRxOrd && medMap["MED-AUG-625"]) {
    const rxDir = path.join(env.UPLOAD_DIR, "prescriptions");
    fs.mkdirSync(rxDir, { recursive: true });
    const rxPath = path.join(rxDir, "demo-rx-augmentin.svg");
    const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
  <rect width="640" height="420" fill="#f8fafc" stroke="#0f102b" stroke-width="4" rx="16"/>
  <rect width="640" height="74" fill="#0f102b" rx="12"/>
  <text x="28" y="42" fill="#ffffff" font-family="sans-serif" font-size="22" font-weight="bold">LAHORE CLINICAL CLINIC — DR. TARIQ SAEED (PMC-44912)</text>
  <text x="28" y="62" fill="#34d399" font-family="monospace" font-size="12">Gulberg III Medical Center · Tel: +92 42 35719922</text>
  <text x="28" y="114" fill="#0f102b" font-family="sans-serif" font-size="16" font-weight="bold">Patient: Mohammad Usman (+92 321 4455667)</text>
  <text x="430" y="114" fill="#64748b" font-family="monospace" font-size="14">Date: 2026-12-02</text>
  <line x1="28" y1="132" x2="612" y2="132" stroke="#cbd5e1" stroke-width="2"/>
  <text x="28" y="182" fill="#4f46e5" font-family="serif" font-size="42" font-weight="bold">Rx</text>
  <text x="96" y="176" fill="#0f102b" font-family="sans-serif" font-size="20" font-weight="bold">1. Tab. Augmentin 625mg (Co-Amoxiclav)</text>
  <text x="96" y="206" fill="#334155" font-family="sans-serif" font-size="15">Sig: 1 Tablet BD (Twice Daily) x 7 Days — Qty: 2 Strips</text>
  <text x="96" y="246" fill="#0f102b" font-family="sans-serif" font-size="16">Diagnosis: Acute Bacterial Pharyngitis</text>
  <line x1="28" y1="320" x2="612" y2="320" stroke="#cbd5e1" stroke-dasharray="6 4"/>
  <text x="28" y="365" fill="#047857" font-family="monospace" font-size="14" font-weight="bold">VERIFIED CLINICAL SCRIPT · DIGITAL SIGN #PK-8821</text>
</svg>`;
    fs.writeFileSync(rxPath, svgContent, "utf8");

    const rxDoc = await Prescription.create({
      tenantId: tenant1._id,
      branchId: branchMain._id,
      customerId: demoCustomer._id,
      fileName: "demo-rx-augmentin.svg",
      originalName: "dr-tariq-augmentin-rx.svg",
      mimeType: "image/svg+xml",
      fileSize: Buffer.byteLength(svgContent, "utf8"),
      storagePath: rxPath,
      doctorName: "Dr. Tariq Saeed (PMC-44912)",
      notes: "1 tablet twice daily for throat infection",
      status: "PENDING_REVIEW",
      auditHistory: [
        {
          action: "UPLOADED",
          actorId: demoCustomer._id,
          actorRole: "CUSTOMER",
          actorName: demoCustomer.name,
          notes: "Uploaded with storefront checkout for pharmacist verification",
          timestamp: new Date(),
        },
      ],
    });

    const augPrice = medMap["MED-AUG-625"].baseSellingPrice;
    const rxOrder = await CustomerOrder.create({
      tenantId: tenant1._id,
      branchId: branchMain._id,
      customerId: demoCustomer._id,
      orderNumber: "ORD-2026-1002",
      subtotal: augPrice * 2,
      discountAmount: 0,
      deliveryCharge: 150,
      totalAmount: augPrice * 2 + 150,
      fulfillmentType: "DELIVERY",
      deliveryAddress: {
        recipientName: "Mohammad Usman",
        phone: "+92 321 4455667",
        street: "House 42-B, Street 7, Cavalry Ground",
        city: "Lahore",
      },
      paymentMethod: "COD",
      paymentStatus: "UNPAID",
      requiresPrescription: true,
      prescriptionId: rxDoc._id,
      prescriptionStatus: "PENDING_REVIEW",
      status: "PRESCRIPTION_REVIEW",
      customerNotes: "Please verify Dr. Tariq prescription and dispatch today.",
      statusHistory: [
        {
          status: "PRESCRIPTION_REVIEW",
          changedBy: demoCustomer.name,
          note: "Order placed and queued for pharmacist prescription verification",
          timestamp: new Date(),
        },
      ],
    });

    rxDoc.orderId = rxOrder._id;
    await rxDoc.save();

    await OrderItem.create([
      {
        tenantId: tenant1._id,
        orderId: rxOrder._id,
        medicineId: medMap["MED-AUG-625"]._id,
        medicineName: "Augmentin 625mg",
        genericName: "Co-Amoxiclav",
        strength: "625mg",
        quantity: 2,
        unitPrice: augPrice,
        totalPrice: augPrice * 2,
        requiresPrescription: true,
      },
    ]);

    await Notification.create({
      tenantId: tenant1._id,
      recipientType: "USER",
      channel: "IN_APP",
      title: "New Rx Order Awaiting Pharmacist Review",
      message: `Order ORD-2026-1002 (${demoCustomer.name}) requires prescription approval before FEFO dispatch.`,
      type: "PRESCRIPTION",
      metadata: { orderId: rxOrder._id.toString(), prescriptionId: rxDoc._id.toString() },
    });
  }

  // 5. Tenant #2: Al-Shifa Care Pharmacy (for multi-tenant isolation & Super Admin SaaS view)
  let tenant2 = await Tenant.findOne({ slug: "al-shifa-pharmacy" });
  if (!tenant2) {
    tenant2 = await Tenant.create({
      name: "Al-Shifa Care Pharmacy",
      slug: "al-shifa-pharmacy",
      status: "TRIAL",
      settings: {
        staffMaxDiscountPercent: 5,
        fefoEnabled: true,
        currency: "PKR",
        timezone: "Asia/Karachi",
        receiptDisclaimer: "Thank you for visiting Al-Shifa Care Pharmacy.",
        taxPercent: 0,
      },
    });
    const pharm2 = await Pharmacy.create({
      tenantId: tenant2._id,
      name: "Al-Shifa Care Pharmacy",
      slug: "al-shifa-pharmacy",
      tagline: "24/7 Clinical Pharmacy — Clifton Karachi",
      email: "hello@alshifacare.pk",
      phone: "+92 21 35839900",
      address: "Plot 12, Block 4, Clifton, Karachi",
      city: "Karachi",
      drugLicenseNo: "DSL-KHI-2026-9910",
      isPublicStorefrontEnabled: true,
    });
    const branch2 = await Branch.create({
      tenantId: tenant2._id,
      pharmacyId: pharm2._id,
      name: "Clifton Block 4",
      code: "KHI-CLF",
      address: "Plot 12, Block 4, Clifton, Karachi",
      city: "Karachi",
      phone: "+92 21 35839900",
      isMain: true,
    });
    const sub2 = await Subscription.create({
      tenantId: tenant2._id,
      planId: plansByCode.FREE_TRIAL._id,
      planCode: "FREE_TRIAL",
      billingCycle: "MONTHLY",
      status: "TRIAL",
      monthlyRevenuePkr: 0,
      trialEndsAt: addDays(14),
      currentPeriodStart: new Date(),
      currentPeriodEnd: addDays(14),
    });
    const owner2 = await User.create({
      tenantId: tenant2._id,
      branchId: branch2._id,
      name: "Dr. Sara Qureshi",
      email: "owner@alshifa.pk",
      phone: "+92 300 8877665",
      passwordHash: demoPass,
      role: "PHARMACY_OWNER",
      permissions: DEFAULT_ROLE_PERMISSIONS.PHARMACY_OWNER,
      status: "ACTIVE",
    });
    await Tenant.updateOne({ _id: tenant2._id }, { $set: { ownerUserId: owner2._id, subscriptionId: sub2._id } });

    const med2 = await Medicine.create({
      tenantId: tenant2._id,
      sku: "ALSH-PAN-500",
      brandName: "Panadol Extra (Al-Shifa Exclusive)",
      genericName: "Paracetamol + Caffeine",
      category: "Pain Relief",
      strength: "500mg",
      dosageForm: "Tablet",
      manufacturer: "GSK",
      basePurchasePrice: 40,
      baseSellingPrice: 52,
      reorderLevel: 20,
      requiresPrescription: false,
    });
    await MedicineBatch.create({
      tenantId: tenant2._id,
      branchId: branch2._id,
      medicineId: med2._id,
      batchNumber: "ALSH-B1",
      expiryDate: addDays(365),
      purchasePrice: 40,
      sellingPrice: 52,
      quantity: 90,
      initialQuantity: 90,
    });
  }

  console.log("[Seed] Completed successfully.");
}

// Allow running via `npm run seed`
if (process.argv[1]?.endsWith("seed.ts") || process.argv[1]?.endsWith("seed.js")) {
  import("../config/db.js").then(async ({ connectDatabase, disconnectDatabase }) => {
    await connectDatabase();
    await seedAllData();
    await disconnectDatabase();
    process.exit(0);
  });
}
