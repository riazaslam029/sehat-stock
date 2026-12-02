import { Router, Request, Response, NextFunction } from "express";
import { Invoice, SaleItem, Medicine, MedicineBatch, CustomerOrder } from "../models/index.js";
import { authenticate, requirePermission, requireStaff } from "../middleware/auth.js";

const router = Router();
router.use(authenticate, requireStaff);

router.get("/summary", requirePermission("REPORTS"), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const tenantId = req.tenantId!;
    const [invoices, saleItems, meds, batches, orders] = await Promise.all([
      Invoice.find({ tenantId }).sort({ createdAt: -1 }).lean(),
      SaleItem.find({ tenantId }).populate("medicineId", "brandName genericName category").lean(),
      Medicine.find({ tenantId, status: "ACTIVE" }).lean(),
      MedicineBatch.find({ tenantId }).lean(),
      CustomerOrder.find({ tenantId }).lean(),
    ]);

    let totalGrossRevenue = 0;
    let totalNetRevenue = 0;
    let totalDiscounts = 0;
    const paymentMap = new Map<string, { amount: number; count: number }>();
    const dayMap = new Map<string, { revenue: number; count: number }>();

    for (const inv of invoices) {
      totalGrossRevenue += inv.subtotal;
      totalNetRevenue += inv.netAmount;
      totalDiscounts += inv.discountAmount;
      const pm = paymentMap.get(inv.paymentMethod) || { amount: 0, count: 0 };
      pm.amount += inv.netAmount;
      pm.count += 1;
      paymentMap.set(inv.paymentMethod, pm);

      const dayKey = new Date(inv.createdAt).toISOString().slice(0, 10);
      const dm = dayMap.get(dayKey) || { revenue: 0, count: 0 };
      dm.revenue += inv.netAmount;
      dm.count += 1;
      dayMap.set(dayKey, dm);
    }

    const topMap = new Map<string, { name: string; generic: string; unitsSold: number; revenue: number }>();
    const catMap = new Map<string, { name: string; unitsSold: number; revenue: number }>();

    for (const si of saleItems) {
      const med = si.medicineId as unknown as { _id: string; brandName: string; genericName: string; category: string };
      if (!med) continue;
      const key = med._id.toString();
      const t = topMap.get(key) || { name: med.brandName, generic: med.genericName, unitsSold: 0, revenue: 0 };
      t.unitsSold += si.quantity;
      t.revenue += si.totalPrice;
      topMap.set(key, t);

      const c = catMap.get(med.category) || { name: med.category, unitsSold: 0, revenue: 0 };
      c.unitsSold += si.quantity;
      c.revenue += si.totalPrice;
      catMap.set(med.category, c);
    }

    const now = Date.now();
    let costValuation = 0;
    let retailValuation = 0;
    let expiringSoonCount = 0;
    const stockByMed = new Map<string, number>();

    for (const b of batches) {
      const days = Math.ceil((new Date(b.expiryDate).getTime() - now) / 86400000);
      if (days > 0) {
        costValuation += b.quantity * b.purchasePrice;
        retailValuation += b.quantity * b.sellingPrice;
        const mk = b.medicineId.toString();
        stockByMed.set(mk, (stockByMed.get(mk) || 0) + b.quantity);
        if (days <= 30 && b.quantity > 0) expiringSoonCount++;
      }
    }

    const lowStockCount = meds.filter((m) => (stockByMed.get(m._id.toString()) || 0) <= m.reorderLevel).length;
    const onlineRevenue = orders
      .filter((o) => o.status !== "CANCELLED" && o.status !== "REJECTED")
      .reduce((s, o) => s + o.totalAmount, 0);

    res.json({
      success: true,
      data: {
        totalGrossRevenue: Number(totalGrossRevenue.toFixed(2)),
        totalNetRevenue: Number(totalNetRevenue.toFixed(2)),
        totalDiscounts: Number(totalDiscounts.toFixed(2)),
        totalInvoices: invoices.length,
        averageBasketValue: invoices.length ? Number((totalNetRevenue / invoices.length).toFixed(2)) : 0,
        onlineOrdersCount: orders.length,
        onlineOrdersRevenue: Number(onlineRevenue.toFixed(2)),
        inventoryCostValuation: Number(costValuation.toFixed(2)),
        inventoryRetailValuation: Number(retailValuation.toFixed(2)),
        lowStockCount,
        expiringSoonCount,
        paymentMethods: Array.from(paymentMap.entries()).map(([name, v]) => ({ name, ...v })),
        categorySales: Array.from(catMap.values()),
        topMedicines: Array.from(topMap.values()).sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 10),
        recentDailySales: Array.from(dayMap.entries())
          .map(([date, v]) => ({ date, ...v }))
          .sort((a, b) => a.date.localeCompare(b.date)),
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
