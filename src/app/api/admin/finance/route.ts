import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';

const expenseSchema = z.object({
  category: z.enum(['product_purchase', 'delivery', 'marketing', 'salary', 'rent', 'other']),
  amount: z.number().positive(),
  description: z.string().min(2),
});

export async function GET(req: NextRequest) {
  const check = requireAdmin(req, 'finance:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { db } = check.auth;
  const validOrders = db.orders.filter((o) => o.status !== 'cancelled');
  const totalIncome = validOrders.reduce((s, o) => s + o.totalAmount, 0);
  const totalCogs = validOrders.reduce(
    (s, o) => s + o.items.reduce((is, i) => is + i.costPrice * i.quantity, 0),
    0
  );
  const totalDiscounts = validOrders.reduce(
    (s, o) => s + o.discountAmount + o.bonusUsed + o.giftCardUsed,
    0
  );
  const refundsTotal = db.returnRequests
    .filter((r) => r.status === 'refunded')
    .reduce((s, r) => {
      const ord = db.orders.find((o) => o.id === r.orderId);
      return s + (ord?.totalAmount || 0);
    }, 0);

  const manualExpensesTotal = db.expenses.reduce((s, e) => s + e.amount, 0);
  const deliveryExpenses = db.expenses
    .filter((e) => e.category === 'delivery')
    .reduce((s, e) => s + e.amount, 0);
  const productPurchaseCost = db.expenses
    .filter((e) => e.category === 'product_purchase')
    .reduce((s, e) => s + e.amount, 0);

  const netProfit = totalIncome - totalCogs - manualExpensesTotal - refundsTotal;

  return NextResponse.json({
    ok: true,
    summary: {
      totalIncome,
      totalCogs,
      totalDiscounts,
      refundsTotal,
      manualExpensesTotal,
      deliveryExpenses,
      productPurchaseCost,
      netProfit,
    },
    expenses: db.expenses,
    payments: validOrders.map((o) => ({
      orderNumber: o.orderNumber,
      customerName: o.customerName,
      method: o.paymentMethod,
      status: o.paymentStatus,
      amount: o.totalAmount,
      createdAt: o.createdAt,
    })),
  });
}

export async function POST(req: NextRequest) {
  const check = requireAdmin(req, 'finance:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const parsed = expenseSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  const { db, admin } = check.auth;
  const expense = {
    id: `exp-${Date.now()}`,
    ...parsed.data,
    incurredAt: new Date().toISOString(),
    createdByAdminId: admin.id,
    createdAt: new Date().toISOString(),
  };

  db.expenses.unshift(expense);
  logAdminAudit(db, admin, 'ADD_EXPENSE', 'expense', expense.id, {
    category: expense.category,
    amount: expense.amount,
  });
  writeDb(db);
  return NextResponse.json({ ok: true, expense }, { status: 201 });
}
