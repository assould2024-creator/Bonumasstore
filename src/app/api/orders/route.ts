import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, resolveAuthContext } from '@/lib/server-context';
import { createOrderTransaction } from '@/lib/store-service';
import { notifyOrderCreated } from '@/lib/telegram-notify';
import { checkRateLimit, sanitizeText } from '@/lib/security';

const createOrderSchema = z.object({
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  address: z.string().optional(),
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  note: z.string().optional(),
  paymentMethod: z.enum(['cash', 'click', 'payme', 'card']),
  receiptImageUrl: z.string().optional(),
  deliveryZoneId: z.string().optional(),
  promoCode: z.string().optional(),
  useBonusAmount: z.number().nonnegative().optional(),
  giftCardCode: z.string().optional(),
  items: z
    .array(
      z.object({
        productId: z.string(),
        variantId: z.string(),
        quantity: z.number().int().positive(),
      })
    )
    .optional(),
});

export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get('scope');
  if (scope === 'admin') {
    const check = requireAdmin(req, 'orders:manage');
    if (!check.ok) {
      return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
    }
    return NextResponse.json({
      ok: true,
      orders: check.auth.db.orders,
      deliveries: check.auth.db.deliveryAssignments,
    });
  }

  const auth = resolveAuthContext(req);
  if (!auth.user) {
    return NextResponse.json({ ok: true, orders: [] });
  }
  // Customer isolation: return ONLY orders owned by this user
  const orders = auth.db.orders.filter((o) => o.userId === auth.user!.id);
  return NextResponse.json({ ok: true, orders });
}

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  const rl = checkRateLimit(`order:${ip}`, 20, 60000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Too many requests' }, { status: 429 });
  }

  const auth = resolveAuthContext(req);
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: 'User session required' }, { status: 400 });
  }

  const raw = await req.json();
  const parsed = createOrderSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  const data = parsed.data;
  if (data.paymentMethod === 'card' && !data.receiptImageUrl) {
    return NextResponse.json(
      { ok: false, error: 'Karta orqali to‘lov uchun chek rasmini yuklang.' },
      { status: 400 }
    );
  }

  const resolvedName = data.customerName?.trim() || `${auth.user.firstName} ${auth.user.lastName || ''}`.trim() || 'Telegram User';
  const resolvedPhone = data.customerPhone?.trim() || auth.user.phone || 'Bot orqali';
  const resolvedLat = data.latitude ?? auth.user.lastLatitude;
  const resolvedLng = data.longitude ?? auth.user.lastLongitude;
  const resolvedAddress =
    data.address?.trim() ||
    (typeof resolvedLat === 'number' && typeof resolvedLng === 'number'
      ? `GPS: ${resolvedLat.toFixed(5)}, ${resolvedLng.toFixed(5)}`
      : 'Bot orqali');

  const result = createOrderTransaction(auth.db, auth.user, {
    ...data,
    customerName: sanitizeText(resolvedName, 120),
    customerPhone: sanitizeText(resolvedPhone, 40),
    address: sanitizeText(resolvedAddress, 400),
    latitude: resolvedLat,
    longitude: resolvedLng,
    note: data.note ? sanitizeText(data.note, 500) : undefined,
    receiptImageUrl: data.receiptImageUrl,
  });

  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }

  // Fire-and-forget Telegram notifications
  notifyOrderCreated(result.order, auth.user.language).catch(() => {});

  return NextResponse.json({ ok: true, order: result.order }, { status: 201 });
}
