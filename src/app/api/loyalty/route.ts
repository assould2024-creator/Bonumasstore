import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { getOrCreateLoyaltyAccount } from '@/lib/db';

export async function GET(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) {
    return NextResponse.json({ ok: true, loyalty: null, referrals: [], giftCards: [] });
  }

  const loyalty = getOrCreateLoyaltyAccount(auth.db, auth.user.id);
  const referrals = auth.db.referrals.filter((r) => r.referrerUserId === auth.user!.id);

  return NextResponse.json({
    ok: true,
    loyalty,
    referralCode: auth.user.referralCode,
    referrals,
    settings: {
      loyaltyEarnPercent: auth.db.settings.loyaltyEarnPercent,
      referralRewardAmount: auth.db.settings.referralRewardAmount,
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  const { giftCardCode } = (await req.json()) as { giftCardCode: string };
  if (!giftCardCode) {
    return NextResponse.json({ ok: false, error: 'Gift card code required' }, { status: 400 });
  }

  const gc = auth.db.giftCards.find(
    (g) => g.code.toUpperCase() === giftCardCode.trim().toUpperCase() && g.isActive
  );
  if (!gc) {
    return NextResponse.json({ ok: false, error: 'Gift card not found or inactive' }, { status: 404 });
  }
  return NextResponse.json({
    ok: true,
    giftCard: {
      code: gc.code,
      currentBalance: gc.currentBalance,
      expiresAt: gc.expiresAt,
    },
  });
}
