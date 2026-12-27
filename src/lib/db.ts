import fs from 'fs';
import path from 'path';
import { Pool } from 'pg';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createInitialDatabase, type StoreDatabase } from './seed-data';
export type { StoreDatabase };
import type { Admin, Language, LoyaltyAccount, ThemeMode, User, VipLevel } from '@/types';
import { SUPER_ADMIN_TELEGRAM_ID } from './telegram-auth';

const LOCAL_DB_PATH = path.join(process.cwd(), 'db', 'local-store.json');

let pgPool: Pool | null = null;
let supabaseAdmin: SupabaseClient | null = null;
let memoryCache: StoreDatabase | null = null;
let lastLoadedMtimeMs = 0;

export function getStorageMode(): 'postgresql' | 'supabase' | 'local-file' {
  if (process.env.DATABASE_URL) return 'postgresql';
  if (process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return 'supabase';
  return 'local-file';
}

export function getPgPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : undefined,
    });
  }
  return pgPool;
}

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  if (!supabaseAdmin) {
    supabaseAdmin = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
      { auth: { persistSession: false } }
    );
  }
  return supabaseAdmin;
}

export function readDb(): StoreDatabase {
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    if (!memoryCache) memoryCache = createInitialDatabase();
    return memoryCache;
  }
  try {
    if (fs.existsSync(LOCAL_DB_PATH)) {
      const stat = fs.statSync(LOCAL_DB_PATH);
      if (memoryCache && stat.mtimeMs === lastLoadedMtimeMs) {
        return memoryCache;
      }
      const raw = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
      const parsed = JSON.parse(raw) as StoreDatabase;
      if (!parsed.settings.cardNumber || parsed.settings.cardNumber === '8600 1404 9900 8955') {
        parsed.settings.cardNumber = '5614 6835 1394 1807';
        parsed.settings.cardHolder = 'Mohirabonu';
      }
      if (!parsed.botCheckouts) {
        parsed.botCheckouts = {};
      }
      memoryCache = parsed;
      lastLoadedMtimeMs = stat.mtimeMs;
      return memoryCache;
    }
  } catch {
    // Fall back to fresh seed if corrupted
  }
  if (memoryCache) return memoryCache;
  const initial = createInitialDatabase();
  writeDb(initial);
  return initial;
}

export function writeDb(db: StoreDatabase): void {
  memoryCache = db;
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    return;
  }
  try {
    const dir = path.dirname(LOCAL_DB_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
    lastLoadedMtimeMs = fs.statSync(LOCAL_DB_PATH).mtimeMs;
  } catch {
    // Ignore read-only filesystem errors in serverless previews
  }
}

export function ensureSuperAdmin(db: StoreDatabase): Admin {
  let superAdmin = db.admins.find((a) => a.telegramId === SUPER_ADMIN_TELEGRAM_ID);
  if (!superAdmin) {
    superAdmin = {
      id: 'admin-super-1',
      telegramId: SUPER_ADMIN_TELEGRAM_ID,
      name: 'Founder Super Admin',
      role: 'SUPER_ADMIN',
      status: 'active',
      isProtected: true,
      createdAt: new Date().toISOString(),
    };
    db.admins.unshift(superAdmin);
    writeDb(db);
  }
  return superAdmin;
}

export function calculateVipLevel(totalSpent: number): VipLevel {
  if (totalSpent >= 15000000) return 'Platinum';
  if (totalSpent >= 6000000) return 'Gold';
  if (totalSpent >= 2000000) return 'Silver';
  return 'Bronze';
}

export function getOrCreateUser(
  db: StoreDatabase,
  input: {
    telegramId: number;
    username?: string;
    firstName?: string;
    lastName?: string;
    language?: Language;
    theme?: ThemeMode;
    referralCode?: string;
  }
): User {
  let user = db.users.find((u) => u.telegramId === input.telegramId);
  if (!user) {
    const refCode = `LX${input.telegramId.toString(36).toUpperCase()}`;
    let referredByUserId: string | undefined;
    if (input.referralCode) {
      const referrer = db.users.find((u) => u.referralCode === input.referralCode);
      if (referrer && referrer.telegramId !== input.telegramId) {
        referredByUserId = referrer.id;
      }
    }

    user = {
      id: `usr-${input.telegramId}`,
      telegramId: input.telegramId,
      username: input.username,
      firstName: input.firstName || 'Guest',
      lastName: input.lastName || '',
      language: input.language || 'uz',
      theme: input.theme || 'dark',
      marketingOptIn: true,
      abandonedCartOptIn: true,
      abandonedCartRemindersSent: 0,
      referralCode: refCode,
      referredByUserId,
      totalSpent: 0,
      ordersCount: 0,
      createdAt: new Date().toISOString(),
    };
    db.users.push(user);

    if (referredByUserId) {
      db.referrals.push({
        id: `ref-${Date.now()}`,
        referrerUserId: referredByUserId,
        referredUserId: user.id,
        status: 'pending',
        rewardAmount: db.settings.referralRewardAmount,
        createdAt: new Date().toISOString(),
      });
    }

    db.loyaltyAccounts[user.id] = {
      userId: user.id,
      balance: 0,
      lifetimeEarned: 0,
      vipLevel: 'Bronze',
      transactions: [],
    };
    writeDb(db);
  } else {
    let changed = false;
    if (input.username && user.username !== input.username) {
      user.username = input.username;
      changed = true;
    }
    if (input.firstName && user.firstName !== input.firstName) {
      user.firstName = input.firstName;
      changed = true;
    }
    if (changed) writeDb(db);
  }
  return user;
}

export function getOrCreateLoyaltyAccount(db: StoreDatabase, userId: string): LoyaltyAccount {
  if (!db.loyaltyAccounts[userId]) {
    db.loyaltyAccounts[userId] = {
      userId,
      balance: 0,
      lifetimeEarned: 0,
      vipLevel: 'Bronze',
      transactions: [],
    };
  }
  return db.loyaltyAccounts[userId];
}

export function logAdminAudit(
  db: StoreDatabase,
  admin: Admin,
  action: string,
  entityType: string,
  entityId?: string,
  details: Record<string, unknown> = {}
): void {
  db.auditLogs.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    adminId: admin.id,
    adminTelegramId: admin.telegramId,
    adminName: admin.name,
    action,
    entityType,
    entityId,
    details,
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}
