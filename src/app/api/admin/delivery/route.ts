import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';
import { updateOrderStatus } from '@/lib/store-service';

export async function GET(req: NextRequest) {
  const check = requireAdmin(req, 'delivery:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { db } = check.auth;
  const assignments = db.deliveryAssignments.map((da) => {
    const order = db.orders.find((o) => o.id === da.orderId);
    return {
      ...da,
      orderNumber: order?.orderNumber,
      customerName: order?.customerName,
      customerPhone: order?.customerPhone,
      address: order?.address,
      latitude: order?.latitude,
      longitude: order?.longitude,
      totalAmount: order?.totalAmount,
      paymentMethod: order?.paymentMethod,
    };
  });

  return NextResponse.json({
    ok: true,
    zones: db.deliveryZones,
    assignments,
  });
}

export async function PATCH(req: NextRequest) {
  const check = requireAdmin(req, 'delivery:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { assignmentId, status, courierName, courierPhone } = (await req.json()) as {
    assignmentId: string;
    status: 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'failed';
    courierName?: string;
    courierPhone?: string;
  };

  const { db, admin } = check.auth;
  const assignment = db.deliveryAssignments.find((d) => d.id === assignmentId);
  if (!assignment) {
    return NextResponse.json({ ok: false, error: 'Delivery assignment not found' }, { status: 404 });
  }

  assignment.status = status;
  if (courierName) assignment.courierName = courierName;
  if (courierPhone) assignment.courierPhone = courierPhone;
  assignment.updatedAt = new Date().toISOString();

  if (status === 'in_transit') {
    updateOrderStatus(db, assignment.orderId, 'shipping', admin, 'Courier in transit');
  } else if (status === 'delivered') {
    assignment.deliveredAt = assignment.updatedAt;
    updateOrderStatus(db, assignment.orderId, 'delivered', admin, 'Delivered by courier');
  }

  logAdminAudit(db, admin, 'UPDATE_DELIVERY', 'delivery', assignment.id, { status });
  writeDb(db);
  return NextResponse.json({ ok: true, assignment });
}
