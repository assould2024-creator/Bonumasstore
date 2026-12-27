import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const check = requireAdmin(req, 'categories:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { id } = await context.params;
  const { db, admin } = check.auth;
  const cat = db.categories.find((c) => c.id === id);
  if (!cat) {
    return NextResponse.json({ ok: false, error: 'Category not found' }, { status: 404 });
  }

  const body = await req.json();
  Object.assign(cat, body, { id: cat.id });
  logAdminAudit(db, admin, 'UPDATE_CATEGORY', 'category', cat.id, {});
  writeDb(db);
  return NextResponse.json({ ok: true, category: cat });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const check = requireAdmin(req, 'categories:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { id } = await context.params;
  const { db, admin } = check.auth;
  const cat = db.categories.find((c) => c.id === id);
  if (!cat) {
    return NextResponse.json({ ok: false, error: 'Category not found' }, { status: 404 });
  }

  cat.isActive = false;
  logAdminAudit(db, admin, 'DELETE_CATEGORY', 'category', cat.id, { slug: cat.slug });
  writeDb(db);
  return NextResponse.json({ ok: true });
}
