import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, resolveAuthContext } from '@/lib/server-context';
import { updateOrderStatus } from '@/lib/store-service';
import { logAdminAudit, writeDb } from '@/lib/db';
import { notifyOrderStatusChanged } from '@/lib/telegram-notify';
import type { OrderStatus } from '@/types';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = resolveAuthContext(req);
  const qrToken = req.nextUrl.searchParams.get('qr');

  const order = auth.db.orders.find((o) => o.id === id || o.orderNumber === id);
  if (!order) {
    return NextResponse.json({ ok: false, error: 'Order not found' }, { status: 404 });
  }

  // Allow access if owner, admin, or valid QR verification token
  const isOwner = auth.user && order.userId === auth.user.id;
  const isAdmin = Boolean(auth.admin);
  const isValidQr = qrToken && qrToken === order.qrToken;

  if (!isOwner && !isAdmin && !isValidQr) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const delivery = auth.db.deliveryAssignments.find((d) => d.orderId === order.id);
  return NextResponse.json({ ok: true, order, delivery });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const check = requireAdmin(req, 'orders:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { id } = await context.params;
  const { status, note } = (await req.json()) as { status: OrderStatus; note?: string };
  const result = updateOrderStatus(check.auth.db, id, status, check.auth.admin, note);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 404 });
  }

  logAdminAudit(check.auth.db, check.auth.admin, 'UPDATE_ORDER_STATUS', 'order', id, { status, note });
  writeDb(check.auth.db);

  const customer = check.auth.db.users.find((u) => u.id === result.order.userId);
  notifyOrderStatusChanged(result.order, customer?.language || 'uz').catch(() => {});

  return NextResponse.json({ ok: true, order: result.order });
}
