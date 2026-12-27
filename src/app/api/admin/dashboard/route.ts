import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-context';

export async function GET(req: NextRequest) {
  const check = requireAdmin(req, 'dashboard:view');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { db, admin } = check.auth;
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const validOrders = db.orders.filter((o) => o.status !== 'cancelled');
  const totalRevenue = validOrders.reduce((s, o) => s + o.totalAmount, 0);
  const todaySales = validOrders
    .filter((o) => new Date(o.createdAt).getTime() >= todayStart)
    .reduce((s, o) => s + o.totalAmount, 0);
  const monthlyRevenue = validOrders
    .filter((o) => new Date(o.createdAt).getTime() >= monthStart)
    .reduce((s, o) => s + o.totalAmount, 0);

  const pendingOrders = db.orders.filter((o) =>
    ['new', 'confirmed', 'processing', 'ready', 'shipping'].includes(o.status)
  ).length;

  const lowStockItems = db.products.flatMap((p) =>
    p.variants
      .filter((v) => v.stock <= v.lowStockThreshold)
      .map((v) => ({
        productId: p.id,
        productName: p.name,
        sku: v.skuVariant,
        size: v.size,
        color: v.color,
        stock: v.stock,
        threshold: v.lowStockThreshold,
      }))
  );

  const bestSellers = [...db.products]
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 5);

  const dailyChart = Array.from({ length: 7 }).map((_, idx) => {
    const d = new Date(Date.now() - (6 - idx) * 86400000);
    const label = `${d.getMonth() + 1}/${d.getDate()}`;
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const dayEnd = dayStart + 86400000;
    const revenue = validOrders
      .filter((o) => {
        const t = new Date(o.createdAt).getTime();
        return t >= dayStart && t < dayEnd;
      })
      .reduce((s, o) => s + o.totalAmount, 0);
    return { label, revenue };
  });

  return NextResponse.json({
    ok: true,
    currentAdmin: admin,
    kpis: {
      totalRevenue,
      totalOrders: db.orders.length,
      todaySales,
      monthlyRevenue,
      totalCustomers: db.users.length,
      totalProducts: db.products.filter((p) => p.isActive).length,
      pendingOrders,
      lowStockCount: lowStockItems.length,
    },
    lowStockItems,
    bestSellers,
    recentOrders: db.orders.slice(0, 10),
    dailyChart,
    auditLogs: db.auditLogs.slice(0, 50),
  });
}
