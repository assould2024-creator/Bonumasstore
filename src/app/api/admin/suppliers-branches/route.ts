import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';

export async function GET(req: NextRequest) {
  const check = requireAdmin(req, 'dashboard:view');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { db } = check.auth;
  return NextResponse.json({
    ok: true,
    suppliers: db.suppliers,
    branches: db.branches,
  });
}

export async function POST(req: NextRequest) {
  const check = requireAdmin(req, 'suppliers:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const body = (await req.json()) as {
    entity: 'supplier' | 'supplier_payment' | 'branch';
    name?: string;
    phone?: string;
    address?: string;
    notes?: string;
    code?: string;
    managerName?: string;
    supplierId?: string;
    amount?: number;
    paymentType?: 'purchase' | 'payment';
  };

  const { db, admin } = check.auth;
  if (body.entity === 'supplier' && body.name && body.phone) {
    const sup = {
      id: `sup-${Date.now()}`,
      name: body.name,
      phone: body.phone,
      address: body.address || '',
      notes: body.notes || '',
      debtAmount: 0,
      totalPurchased: 0,
      payments: [],
      createdAt: new Date().toISOString(),
    };
    db.suppliers.unshift(sup);
    logAdminAudit(db, admin, 'ADD_SUPPLIER', 'supplier', sup.id, { name: sup.name });
    writeDb(db);
    return NextResponse.json({ ok: true, supplier: sup }, { status: 201 });
  }

  if (body.entity === 'supplier_payment' && body.supplierId && body.amount) {
    const sup = db.suppliers.find((s) => s.id === body.supplierId);
    if (!sup) return NextResponse.json({ ok: false, error: 'Supplier not found' }, { status: 404 });
    const pt = body.paymentType || 'payment';
    if (pt === 'purchase') {
      sup.totalPurchased += body.amount;
      sup.debtAmount += body.amount;
    } else {
      sup.debtAmount = Math.max(0, sup.debtAmount - body.amount);
    }
    sup.payments.unshift({
      id: `sp-${Date.now()}`,
      amount: body.amount,
      paymentType: pt,
      note: body.notes || '',
      createdAt: new Date().toISOString(),
    });
    logAdminAudit(db, admin, 'SUPPLIER_PAYMENT', 'supplier', sup.id, { amount: body.amount, pt });
    writeDb(db);
    return NextResponse.json({ ok: true, supplier: sup });
  }

  if (body.entity === 'branch' && body.name && body.code) {
    const branch = {
      id: `br-${Date.now()}`,
      name: body.name,
      code: body.code,
      address: body.address || '',
      phone: body.phone || '',
      managerName: body.managerName || '',
      isMain: false,
      isActive: true,
    };
    db.branches.push(branch);
    logAdminAudit(db, admin, 'ADD_BRANCH', 'branch', branch.id, { name: branch.name });
    writeDb(db);
    return NextResponse.json({ ok: true, branch }, { status: 201 });
  }

  return NextResponse.json({ ok: false, error: 'Invalid payload' }, { status: 400 });
}
