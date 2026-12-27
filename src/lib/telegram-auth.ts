import crypto from 'crypto';
import type { AdminRole } from '@/types';

export const SUPER_ADMIN_TELEGRAM_ID = Number(
  process.env.SUPER_ADMIN_TELEGRAM_ID || '8682932384'
);

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface ValidatedInitData {
  valid: boolean;
  user?: TelegramWebAppUser;
  authDate?: number;
  error?: string;
}

/**
 * Validates Telegram WebApp `initData` using HMAC-SHA256 per Telegram Bot API spec:
 * secret_key = HMAC_SHA256("WebAppData", bot_token)
 * hash = HMAC_SHA256(secret_key, data_check_string)
 */
export function validateTelegramInitData(
  initData: string,
  botToken: string = process.env.TELEGRAM_BOT_TOKEN || '',
  maxAgeSeconds = 7 * 86400
): ValidatedInitData {
  if (!initData || !botToken) {
    return { valid: false, error: 'Missing initData or bot token' };
  }

  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) {
      return { valid: false, error: 'Missing hash in initData' };
    }

    const authDateStr = params.get('auth_date');
    const authDate = authDateStr ? Number(authDateStr) : 0;
    if (authDate > 0) {
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (nowSeconds - authDate > maxAgeSeconds) {
        return { valid: false, error: 'Telegram initData expired' };
      }
    }

    params.delete('hash');
    const entries = Array.from(params.entries()).sort(([a], [b]) => a.localeCompare(b));
    const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');

    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(botToken)
      .digest();

    const calculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex');

    const hashBuf = Buffer.from(hash, 'hex');
    const calcBuf = Buffer.from(calculatedHash, 'hex');
    if (hashBuf.length !== calcBuf.length || !crypto.timingSafeEqual(hashBuf, calcBuf)) {
      return { valid: false, error: 'Invalid Telegram initData signature' };
    }

    const userJson = params.get('user');
    const user = userJson ? (JSON.parse(userJson) as TelegramWebAppUser) : undefined;
    return { valid: true, user, authDate };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Failed to parse initData',
    };
  }
}

export type Permission =
  | 'dashboard:view'
  | 'admins:manage'
  | 'orders:manage'
  | 'customers:view'
  | 'delivery:manage'
  | 'products:manage'
  | 'categories:manage'
  | 'inventory:manage'
  | 'finance:manage'
  | 'suppliers:manage'
  | 'branches:manage'
  | 'marketing:manage'
  | 'returns:manage'
  | 'reviews:moderate'
  | 'reports:export'
  | 'audit:view'
  | 'ai_analyst:use'
  | 'settings:manage';

export const ROLE_PERMISSIONS: Record<AdminRole, Permission[]> = {
  SUPER_ADMIN: [
    'dashboard:view',
    'admins:manage',
    'orders:manage',
    'customers:view',
    'delivery:manage',
    'products:manage',
    'categories:manage',
    'inventory:manage',
    'finance:manage',
    'suppliers:manage',
    'branches:manage',
    'marketing:manage',
    'returns:manage',
    'reviews:moderate',
    'reports:export',
    'audit:view',
    'ai_analyst:use',
    'settings:manage',
  ],
  MANAGER: [
    'dashboard:view',
    'orders:manage',
    'customers:view',
    'delivery:manage',
    'returns:manage',
    'reviews:moderate',
    'reports:export',
    'ai_analyst:use',
  ],
  PRODUCT_ADMIN: [
    'dashboard:view',
    'products:manage',
    'categories:manage',
    'inventory:manage',
    'branches:manage',
    'suppliers:manage',
    'reports:export',
  ],
  FINANCE_ADMIN: [
    'dashboard:view',
    'finance:manage',
    'suppliers:manage',
    'reports:export',
    'ai_analyst:use',
  ],
  MARKETING_ADMIN: [
    'dashboard:view',
    'marketing:manage',
    'customers:view',
    'reviews:moderate',
    'reports:export',
  ],
};

export function hasPermission(role: AdminRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}
