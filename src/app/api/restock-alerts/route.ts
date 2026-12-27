import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { writeDb } from '@/lib/db';

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: 'User session required' }, { status: 400 });
  }

  const { productId, variantId } = (await req.json()) as {
    productId: string;
    variantId?: string;
  };
  if (!productId) {
    return NextResponse.json({ ok: false, error: 'productId required' }, { status: 400 });
  }

  const existing = auth.db.restockSubscriptions.find(
    (s) => s.userId === auth.user!.id && s.productId === productId && s.variantId === variantId
  );

  if (!existing) {
    auth.db.restockSubscriptions.push({
      id: `rst-${Date.now()}`,
      userId: auth.user.id,
      telegramId: auth.user.telegramId,
      productId,
      variantId,
      notified: false,
      createdAt: new Date().toISOString(),
    });
    writeDb(auth.db);
  }

  return NextResponse.json({ ok: true });
}
