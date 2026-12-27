import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { validatePromoCode } from '@/lib/store-service';

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  const { code, subtotal } = (await req.json()) as { code: string; subtotal: number };
  if (!code || typeof subtotal !== 'number') {
    return NextResponse.json({ ok: false, error: 'Code and subtotal required' }, { status: 400 });
  }
  const result = validatePromoCode(auth.db, code, subtotal, auth.user?.id || 'guest');
  return NextResponse.json({ ok: result.valid, ...result });
}
