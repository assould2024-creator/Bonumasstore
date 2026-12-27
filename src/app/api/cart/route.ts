import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { writeDb } from '@/lib/db';
import { getEffectiveProductPrice } from '@/lib/store-service';

export async function GET(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) {
    return NextResponse.json({ ok: true, items: [], subtotal: 0 });
  }
  const cart = auth.db.carts[auth.user.id] || { items: [], updatedAt: new Date().toISOString() };
  const enriched = cart.items
    .map((ci) => {
      const product = auth.db.products.find((p) => p.id === ci.productId && p.isActive);
      const variant = product?.variants.find((v) => v.id === ci.variantId);
      if (!product || !variant) return null;
      const effective = getEffectiveProductPrice(auth.db, product);
      return {
        ...ci,
        product,
        variant,
        unitPrice: effective.price,
        lineTotal: effective.price * ci.quantity,
      };
    })
    .filter(Boolean);

  const subtotal = enriched.reduce((sum, item) => sum + (item?.lineTotal || 0), 0);
  return NextResponse.json({
    ok: true,
    items: enriched,
    promoCode: cart.promoCode,
    subtotal,
  });
}

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: 'User session required' }, { status: 400 });
  }

  const body = (await req.json()) as {
    action?: 'add' | 'update' | 'remove' | 'switch_variant' | 'clear';
    productId?: string;
    variantId?: string;
    newVariantId?: string;
    quantity?: number;
  };

  if (!auth.db.carts[auth.user.id]) {
    auth.db.carts[auth.user.id] = { items: [], updatedAt: new Date().toISOString() };
  }
  const cart = auth.db.carts[auth.user.id];

  if (body.action === 'clear') {
    cart.items = [];
    cart.promoCode = undefined;
  } else if (body.action === 'remove' && body.variantId) {
    cart.items = cart.items.filter((i) => i.variantId !== body.variantId);
  } else if (body.action === 'switch_variant' && body.variantId && body.newVariantId) {
    const existing = cart.items.find((i) => i.variantId === body.variantId);
    if (existing) {
      existing.variantId = body.newVariantId;
    }
  } else if (body.action === 'update' && body.variantId && typeof body.quantity === 'number') {
    const existing = cart.items.find((i) => i.variantId === body.variantId);
    if (existing) {
      if (body.quantity <= 0) {
        cart.items = cart.items.filter((i) => i.variantId !== body.variantId);
      } else {
        existing.quantity = body.quantity;
      }
    }
  } else if (body.productId && body.variantId) {
    const qty = Math.max(1, body.quantity || 1);
    const existing = cart.items.find((i) => i.variantId === body.variantId);
    if (existing) {
      existing.quantity += qty;
    } else {
      cart.items.push({
        id: `ci-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        productId: body.productId,
        variantId: body.variantId,
        quantity: qty,
      });
    }
  }

  cart.updatedAt = new Date().toISOString();
  writeDb(auth.db);
  return NextResponse.json({ ok: true, count: cart.items.reduce((s, i) => s + i.quantity, 0) });
}
