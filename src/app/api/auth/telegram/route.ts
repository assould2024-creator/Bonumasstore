import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { getOrCreateLoyaltyAccount, writeDb } from '@/lib/db';
import { SUPER_ADMIN_TELEGRAM_ID } from '@/lib/telegram-auth';

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (auth.error) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: 401 });
  }

  let body: { language?: 'uz' | 'ru' | 'en'; theme?: 'light' | 'dark'; marketingOptIn?: boolean; abandonedCartOptIn?: boolean } = {};
  try {
    body = await req.json();
  } catch {
    // empty body ok
  }

  if (auth.user) {
    if (body.language) auth.user.language = body.language;
    if (body.theme) auth.user.theme = body.theme;
    if (typeof body.marketingOptIn === 'boolean') auth.user.marketingOptIn = body.marketingOptIn;
    if (typeof body.abandonedCartOptIn === 'boolean') auth.user.abandonedCartOptIn = body.abandonedCartOptIn;
    writeDb(auth.db);
  }

  const loyalty = auth.user ? getOrCreateLoyaltyAccount(auth.db, auth.user.id) : null;

  return NextResponse.json({
    ok: true,
    verifiedViaTelegram: auth.verifiedViaTelegram,
    user: auth.user,
    loyalty,
    isAdmin: Boolean(auth.admin),
    admin: auth.admin
      ? {
          id: auth.admin.id,
          telegramId: auth.admin.telegramId,
          name: auth.admin.name,
          role: auth.admin.role,
          isInitialSuperAdmin: auth.admin.telegramId === SUPER_ADMIN_TELEGRAM_ID,
        }
      : null,
  });
}
