import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, resolveAuthContext } from '@/lib/server-context';
import { getEffectiveProductPrice } from '@/lib/store-service';
import { logAdminAudit, writeDb } from '@/lib/db';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = resolveAuthContext(req);
  const product = auth.db.products.find((p) => p.id === id && p.isActive);
  if (!product) {
    return NextResponse.json({ ok: false, error: 'Product not found' }, { status: 404 });
  }

  product.viewsCount += 1;
  if (auth.user) {
    const list = auth.db.recentlyViewed[auth.user.id] || [];
    const filtered = list.filter((x) => x.productId !== product.id);
    filtered.unshift({ productId: product.id, viewedAt: new Date().toISOString() });
    auth.db.recentlyViewed[auth.user.id] = filtered.slice(0, 20);
  }
  writeDb(auth.db);

  const reviews = auth.db.reviews.filter((r) => r.productId === product.id && r.status === 'approved');
  const related = auth.db.products
    .filter((p) => p.id !== product.id && p.isActive && (p.categoryId === product.categoryId || p.style === product.style))
    .slice(0, 4)
    .map((p) => ({ ...p, effective: getEffectiveProductPrice(auth.db, p) }));

  return NextResponse.json({
    ok: true,
    product: { ...product, effective: getEffectiveProductPrice(auth.db, product) },
    reviews,
    related,
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const check = requireAdmin(req, 'products:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { id } = await context.params;
  const { db, admin } = check.auth;
  const product = db.products.find((p) => p.id === id);
  if (!product) {
    return NextResponse.json({ ok: false, error: 'Product not found' }, { status: 404 });
  }

  const body = (await req.json()) as Partial<typeof product>;
  const oldPrice = product.price;
  Object.assign(product, {
    ...body,
    id: product.id,
    variants: body.variants ?? product.variants,
    images: body.images ?? product.images,
  });

  logAdminAudit(db, admin, 'UPDATE_PRODUCT', 'product', product.id, {
    oldPrice,
    newPrice: product.price,
  });
  writeDb(db);
  return NextResponse.json({ ok: true, product });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const check = requireAdmin(req, 'products:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { id } = await context.params;
  const { db, admin } = check.auth;
  const product = db.products.find((p) => p.id === id);
  if (!product) {
    return NextResponse.json({ ok: false, error: 'Product not found' }, { status: 404 });
  }

  product.isActive = false;
  logAdminAudit(db, admin, 'DELETE_PRODUCT', 'product', product.id, { sku: product.sku });
  writeDb(db);
  return NextResponse.json({ ok: true });
}
