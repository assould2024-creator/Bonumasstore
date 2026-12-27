import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { writeDb } from '@/lib/db';
import { getEffectiveProductPrice } from '@/lib/store-service';

export async function GET(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) return NextResponse.json({ ok: true, items: [] });

  const ids = auth.db.wishlists[auth.user.id] || [];
  const items = ids
    .map((id) => auth.db.products.find((p) => p.id === id && p.isActive))
    .filter(Boolean)
    .map((p) => ({ ...p!, effective: getEffectiveProductPrice(auth.db, p!) }));

  return NextResponse.json({ ok: true, items });
}

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) return NextResponse.json({ ok: false, error: 'Session required' }, { status: 400 });

  const { productId } = (await req.json()) as { productId: string };
  if (!productId) return NextResponse.json({ ok: false, error: 'productId required' }, { status: 400 });

  const list = auth.db.wishlists[auth.user.id] || [];
  const idx = list.indexOf(productId);
  let added = false;
  if (idx >= 0) {
    list.splice(idx, 1);
  } else {
    list.unshift(productId);
    added = true;
  }
  auth.db.wishlists[auth.user.id] = list;
  writeDb(auth.db);
  return NextResponse.json({ ok: true, added, count: list.length });
}
