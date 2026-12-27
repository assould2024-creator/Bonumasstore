import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';
import { SUPER_ADMIN_TELEGRAM_ID } from '@/lib/telegram-auth';
import type { AdminRole } from '@/types';

const addAdminSchema = z.object({
  telegramId: z.number().int().positive(),
  name: z.string().min(2),
  role: z.enum(['SUPER_ADMIN', 'MANAGER', 'PRODUCT_ADMIN', 'FINANCE_ADMIN', 'MARKETING_ADMIN']),
});

export async function GET(req: NextRequest) {
  const check = requireAdmin(req, 'admins:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }
  return NextResponse.json({ ok: true, admins: check.auth.db.admins });
}

export async function POST(req: NextRequest) {
  const check = requireAdmin(req, 'admins:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }
  if (check.auth.admin.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ ok: false, error: 'Only SUPER_ADMIN can add admins' }, { status: 403 });
  }

  const parsed = addAdminSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  const { db, admin } = check.auth;
  if (db.admins.some((a) => a.telegramId === parsed.data.telegramId)) {
    return NextResponse.json({ ok: false, error: 'Admin with this Telegram ID already exists' }, { status: 409 });
  }

  const newAdmin = {
    id: `adm-${Date.now()}`,
    telegramId: parsed.data.telegramId,
    name: parsed.data.name,
    role: parsed.data.role as AdminRole,
    status: 'active' as const,
    isProtected: false,
    createdByAdminId: admin.id,
    createdAt: new Date().toISOString(),
  };

  db.admins.push(newAdmin);
  logAdminAudit(db, admin, 'ADD_ADMIN', 'admin', newAdmin.id, {
    targetTelegramId: newAdmin.telegramId,
    role: newAdmin.role,
  });
  writeDb(db);
  return NextResponse.json({ ok: true, admin: newAdmin }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const check = requireAdmin(req, 'admins:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { targetAdminId, role, status, name } = (await req.json()) as {
    targetAdminId: string;
    role?: AdminRole;
    status?: 'active' | 'blocked';
    name?: string;
  };

  const { db, admin } = check.auth;
  const target = db.admins.find((a) => a.id === targetAdminId);
  if (!target) return NextResponse.json({ ok: false, error: 'Admin not found' }, { status: 404 });

  if (target.telegramId === SUPER_ADMIN_TELEGRAM_ID || target.isProtected) {
    if (status === 'blocked' || (role && role !== 'SUPER_ADMIN')) {
      return NextResponse.json(
        { ok: false, error: 'Initial Super Admin is protected and cannot be blocked or demoted.' },
        { status: 403 }
      );
    }
  }

  if (role) target.role = role;
  if (status) target.status = status;
  if (name) target.name = name;

  logAdminAudit(db, admin, 'UPDATE_ADMIN', 'admin', target.id, { role, status });
  writeDb(db);
  return NextResponse.json({ ok: true, admin: target });
}

export async function DELETE(req: NextRequest) {
  const check = requireAdmin(req, 'admins:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const targetAdminId = req.nextUrl.searchParams.get('id');
  const { db, admin } = check.auth;
  const target = db.admins.find((a) => a.id === targetAdminId);
  if (!target) return NextResponse.json({ ok: false, error: 'Admin not found' }, { status: 404 });

  if (target.telegramId === SUPER_ADMIN_TELEGRAM_ID || target.isProtected) {
    return NextResponse.json(
      { ok: false, error: 'Initial Super Admin is protected and cannot be deleted.' },
      { status: 403 }
    );
  }

  db.admins = db.admins.filter((a) => a.id !== targetAdminId);
  logAdminAudit(db, admin, 'DELETE_ADMIN', 'admin', target.id, { targetTelegramId: target.telegramId });
  writeDb(db);
  return NextResponse.json({ ok: true });
}
