import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, resolveAuthContext } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';
import { sanitizeText } from '@/lib/security';

const returnSchema = z.object({
  orderId: z.string().min(1),
  type: z.enum(['return', 'exchange']),
  requestedSize: z.string().optional(),
  requestedColor: z.string().optional(),
  reason: z.string().min(2),
  comment: z.string().default(''),
  images: z.array(z.string()).max(4).optional(),
});

export async function GET(req: NextRequest) {
  const scope = req.nextUrl.searchParams.get('scope');
  if (scope === 'admin') {
    const check = requireAdmin(req, 'returns:manage');
    if (!check.ok) return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
    return NextResponse.json({ ok: true, requests: check.auth.db.returnRequests });
  }

  const auth = resolveAuthContext(req);
  if (!auth.user) return NextResponse.json({ ok: true, requests: [] });
  return NextResponse.json({
    ok: true,
    requests: auth.db.returnRequests.filter((r) => r.userId === auth.user!.id),
  });
}

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) return NextResponse.json({ ok: false, error: 'Session required' }, { status: 400 });

  const parsed = returnSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  const order = auth.db.orders.find(
    (o) => o.id === parsed.data.orderId && o.userId === auth.user!.id
  );
  if (!order) return NextResponse.json({ ok: false, error: 'Order not found' }, { status: 404 });

  const record = {
    id: `ret-${Date.now()}`,
    orderId: order.id,
    userId: auth.user.id,
    type: parsed.data.type,
    requestedSize: parsed.data.requestedSize,
    requestedColor: parsed.data.requestedColor,
    reason: sanitizeText(parsed.data.reason, 200),
    comment: sanitizeText(parsed.data.comment, 500),
    images: parsed.data.images || [],
    status: 'pending' as const,
    createdAt: new Date().toISOString(),
  };

  auth.db.returnRequests.unshift(record);
  order.status = 'return_requested';
  writeDb(auth.db);
  return NextResponse.json({ ok: true, request: record }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const check = requireAdmin(req, 'returns:manage');
  if (!check.ok) return NextResponse.json({ ok: false, error: check.message }, { status: check.status });

  const { requestId, status, adminNote } = (await req.json()) as {
    requestId: string;
    status: 'approved' | 'rejected' | 'completed' | 'refunded';
    adminNote?: string;
  };
  const reqObj = check.auth.db.returnRequests.find((r) => r.id === requestId);
  if (!reqObj) return NextResponse.json({ ok: false, error: 'Request not found' }, { status: 404 });

  reqObj.status = status;
  if (adminNote) reqObj.adminNote = sanitizeText(adminNote, 400);
  logAdminAudit(check.auth.db, check.auth.admin, 'UPDATE_RETURN_REQUEST', 'return_request', requestId, { status });
  writeDb(check.auth.db);
  return NextResponse.json({ ok: true, request: reqObj });
}
