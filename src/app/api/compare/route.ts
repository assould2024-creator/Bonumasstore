import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { writeDb } from '@/lib/db';
import { getEffectiveProductPrice } from '@/lib/store-service';

export async function GET(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) return NextResponse.json({ ok: true, items: [] });

  const ids = auth.db.comparisons[auth.user.id] || [];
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
  const list = auth.db.comparisons[auth.user.id] || [];
  if (list.includes(productId)) {
    auth.db.comparisons[auth.user.id] = list.filter((id) => id !== productId);
  } else {
    if (list.length >= 3) list.pop();
    list.unshift(productId);
    auth.db.comparisons[auth.user.id] = list;
  }
  writeDb(auth.db);
  return NextResponse.json({ ok: true, ids: auth.db.comparisons[auth.user.id] });
}
