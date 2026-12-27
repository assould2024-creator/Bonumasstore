import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { writeDb } from '@/lib/db';
import { getEffectiveProductPrice } from '@/lib/store-service';

export async function GET(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) return NextResponse.json({ ok: true, items: [] });

  const entries = auth.db.recentlyViewed[auth.user.id] || [];
  const items = entries
    .map((e) => auth.db.products.find((p) => p.id === e.productId && p.isActive))
    .filter(Boolean)
    .map((p) => ({ ...p!, effective: getEffectiveProductPrice(auth.db, p!) }));

  return NextResponse.json({ ok: true, items });
}

export async function DELETE(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (auth.user) {
    auth.db.recentlyViewed[auth.user.id] = [];
    writeDb(auth.db);
  }
  return NextResponse.json({ ok: true });
}
