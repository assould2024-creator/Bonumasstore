import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';
import { sendTelegramMessage } from '@/lib/telegram-notify';
import { formatPrice } from '@/lib/format';

export async function GET(req: NextRequest) {
  const check = requireAdmin(req, 'inventory:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { db } = check.auth;
  let totalCostValuation = 0;
  let totalRetailValuation = 0;

  const stockMatrix = db.products
    .filter((p) => p.isActive)
    .flatMap((p) =>
      p.variants.map((v) => {
        totalCostValuation += v.stock * p.costPrice;
        totalRetailValuation += v.stock * p.price;
        return {
          productId: p.id,
          variantId: v.id,
          productName: p.name,
          skuVariant: v.skuVariant,
          size: v.size,
          color: v.color,
          branchId: v.branchId,
          stock: v.stock,
          lowStockThreshold: v.lowStockThreshold,
          isLowStock: v.stock > 0 && v.stock <= v.lowStockThreshold,
          isOutOfStock: v.stock === 0,
        };
      })
    );

  return NextResponse.json({
    ok: true,
    valuation: { totalCostValuation, totalRetailValuation },
    stockMatrix,
    transactions: db.inventoryTransactions.slice(0, 100),
  });
}

export async function POST(req: NextRequest) {
  const check = requireAdmin(req, 'inventory:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { productId, variantId, transactionType, quantity, targetBranchId, note } = (await req.json()) as {
    productId: string;
    variantId: string;
    transactionType: 'stock_in' | 'stock_out' | 'transfer' | 'adjustment' | 'set';
    quantity: number;
    targetBranchId?: string;
    note?: string;
  };

  const { db, admin } = check.auth;
  const product = db.products.find((p) => p.id === productId);
  const variant = product?.variants.find((v) => v.id === variantId);
  if (!product || !variant) {
    return NextResponse.json({ ok: false, error: 'Product variant not found' }, { status: 404 });
  }

  const prevStock = variant.stock;
  const qty = Math.max(0, Math.round(quantity));
  if (transactionType !== 'set' && qty <= 0) {
    return NextResponse.json({ ok: false, error: 'Quantity must be > 0' }, { status: 400 });
  }

  let delta = qty;
  let recordedType: 'stock_in' | 'stock_out' | 'transfer' | 'adjustment' =
    transactionType === 'set' ? 'adjustment' : transactionType;
  if (transactionType === 'set') {
    delta = qty - prevStock;
    variant.stock = qty;
  } else if (transactionType === 'stock_out') {
    if (variant.stock < qty) {
      return NextResponse.json({ ok: false, error: 'Insufficient stock for stock out' }, { status: 400 });
    }
    variant.stock -= qty;
    delta = -qty;
  } else if (transactionType === 'transfer' && targetBranchId) {
    variant.branchId = targetBranchId;
    delta = 0;
  } else {
    variant.stock += qty;
  }

  db.inventoryTransactions.unshift({
    id: `itx-${Date.now()}`,
    variantId: variant.id,
    productId: product.id,
    productName: product.name.en,
    size: variant.size,
    color: variant.color,
    branchId: variant.branchId,
    targetBranchId,
    transactionType: recordedType,
    quantityChange: delta,
    quantityAfter: variant.stock,
    unitCost: product.costPrice,
    note: note || transactionType,
    adminName: admin.name,
    createdAt: new Date().toISOString(),
  });

  if (prevStock === 0 && variant.stock > 0) {
    const subs = db.restockSubscriptions.filter(
      (s) => s.productId === product.id && !s.notified
    );
    for (const sub of subs) {
      sub.notified = true;
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
      sendTelegramMessage(
        sub.telegramId,
        `🔔 <b>${product.name.uz}</b> yana omborga keldi!\nNarxi: ${formatPrice(product.price)}\nO‘lcham: ${variant.size}`,
        { webAppUrl: appUrl, buttonText: '🛍 Xarid qilish' }
      ).catch(() => {});
    }
  }

  logAdminAudit(db, admin, 'INVENTORY_MOVEMENT', 'inventory', variant.id, {
    transactionType,
    delta,
    stockAfter: variant.stock,
  });
  writeDb(db);
  return NextResponse.json({ ok: true, variant });
}
