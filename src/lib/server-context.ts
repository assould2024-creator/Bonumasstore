import { NextRequest } from 'next/server';
import {
  SUPER_ADMIN_TELEGRAM_ID,
  hasPermission,
  validateTelegramInitData,
  type Permission,
} from './telegram-auth';
import { ensureSuperAdmin, getOrCreateUser, readDb, type StoreDatabase } from './db';
import type { Admin, User } from '@/types';

export interface AuthContext {
  db: StoreDatabase;
  telegramId: number | null;
  user: User | null;
  admin: Admin | null;
  verifiedViaTelegram: boolean;
  error?: string;
}

/**
 * Resolves the caller identity from Telegram WebApp `initData` (HMAC-SHA256 verified).
 * Never trusts raw frontend-sent Telegram IDs for admin authorization.
 */
export function resolveAuthContext(req: NextRequest): AuthContext {
  const db = readDb();
  ensureSuperAdmin(db);

  const initData =
    req.headers.get('x-telegram-init-data') ||
    req.nextUrl.searchParams.get('initData') ||
    '';

  if (initData) {
    const validation = validateTelegramInitData(initData);
    if (!validation.valid || !validation.user) {
      return {
        db,
        telegramId: null,
        user: null,
        admin: null,
        verifiedViaTelegram: false,
        error: validation.error || 'Invalid Telegram initData',
      };
    }

    const tgUser = validation.user;
    const user = getOrCreateUser(db, {
      telegramId: tgUser.id,
      username: tgUser.username,
      firstName: tgUser.first_name,
      lastName: tgUser.last_name,
    });

    const admin =
      db.admins.find((a) => a.telegramId === tgUser.id && a.status === 'active') || null;

    return {
      db,
      telegramId: tgUser.id,
      user,
      admin,
      verifiedViaTelegram: true,
    };
  }

  // Guest / browser session (no login required for browsing storefront)
  const guestSessionId = req.headers.get('x-guest-session-id');
  if (guestSessionId && /^\d{4,15}$/.test(guestSessionId)) {
    const numericId = Number(guestSessionId);
    // IMPORTANT: Never grant admin privileges from unverified guest header!
    const user = getOrCreateUser(db, {
      telegramId: numericId,
      firstName: 'Guest',
    });
    return {
      db,
      telegramId: numericId,
      user,
      admin: null,
      verifiedViaTelegram: false,
    };
  }

  return {
    db,
    telegramId: null,
    user: null,
    admin: null,
    verifiedViaTelegram: false,
  };
}

export function requireAdmin(
  req: NextRequest,
  requiredPermission?: Permission
):
  | { ok: true; auth: AuthContext & { admin: Admin } }
  | { ok: false; status: number; message: string } {
  const auth = resolveAuthContext(req);
  if (auth.error) {
    return { ok: false, status: 401, message: auth.error };
  }

  // Also support signed admin token header in local dev only if explicitly verified against Super Admin ID + bot token HMAC
  if (!auth.verifiedViaTelegram || !auth.admin) {
    return {
      ok: false,
      status: 403,
      message: 'Admin authentication via verified Telegram WebApp initData is required.',
    };
  }

  if (auth.admin.status !== 'active') {
    return { ok: false, status: 403, message: 'Admin account is blocked.' };
  }

  if (requiredPermission && !hasPermission(auth.admin.role, requiredPermission)) {
    return {
      ok: false,
      status: 403,
      message: `Insufficient permissions (${requiredPermission} required).`,
    };
  }

  return { ok: true, auth: auth as AuthContext & { admin: Admin } };
}

export function isInitialSuperAdmin(telegramId: number): boolean {
  return telegramId === SUPER_ADMIN_TELEGRAM_ID;
}
