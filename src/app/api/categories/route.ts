import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, resolveAuthContext } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';

const categorySchema = z.object({
  slug: z.string().min(2),
  icon: z.string().default('Tag'),
  sortOrder: z.number().int().default(20),
  name: z.object({ uz: z.string().min(1), ru: z.string().min(1), en: z.string().min(1) }),
  description: z.object({ uz: z.string().default(''), ru: z.string().default(''), en: z.string().default('') }),
});

export async function GET(req: NextRequest) {
  const { db } = resolveAuthContext(req);
  const categories = db.categories
    .filter((c) => c.isActive)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  return NextResponse.json({ ok: true, categories });
}

export async function POST(req: NextRequest) {
  const check = requireAdmin(req, 'categories:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const parsed = categorySchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  const { db, admin } = check.auth;
  const cat = {
    id: `cat-${Date.now()}`,
    ...parsed.data,
    isActive: true,
  };
  db.categories.push(cat);
  logAdminAudit(db, admin, 'CREATE_CATEGORY', 'category', cat.id, { slug: cat.slug });
  writeDb(db);
  return NextResponse.json({ ok: true, category: cat }, { status: 201 });
}
