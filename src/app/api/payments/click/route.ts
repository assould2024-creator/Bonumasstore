import { NextRequest, NextResponse } from 'next/server';
import { readDb, writeDb } from '@/lib/db';
import { verifyClickSignature } from '@/lib/security';

export async function POST(req: NextRequest) {
  const merchantId = process.env.CLICK_MERCHANT_ID || '';
  const serviceId = process.env.CLICK_SERVICE_ID || '';
  const secretKey = process.env.CLICK_SECRET_KEY || '';

  const contentType = req.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const { orderId } = (await req.json()) as { orderId: string };
    const db = readDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (!order) return NextResponse.json({ ok: false, error: 'Order not found' }, { status: 404 });

    if (!merchantId || !serviceId) {
      return NextResponse.json({
        ok: false,
        configured: false,
        error: 'Click API credentials (CLICK_MERCHANT_ID, CLICK_SERVICE_ID, CLICK_SECRET_KEY) are not configured in .env.',
      }, { status: 503 });
    }

    const checkoutUrl = `https://my.click.uz/services/pay?service_id=${serviceId}&merchant_id=${merchantId}&amount=${order.totalAmount}&transaction_param=${order.orderNumber}`;
    return NextResponse.json({ ok: true, configured: true, checkoutUrl });
  }

  // Click Merchant API Prepare/Complete Webhook
  const form = await req.formData();
  const clickTransId = String(form.get('click_trans_id') || '');
  const formServiceId = String(form.get('service_id') || '');
  const merchantTransId = String(form.get('merchant_trans_id') || '');
  const merchantPrepareId = String(form.get('merchant_prepare_id') || '');
  const amount = String(form.get('amount') || '');
  const action = String(form.get('action') || '');
  const signTime = String(form.get('sign_time') || '');
  const signString = String(form.get('sign_string') || '');

  if (
    !verifyClickSignature({
      clickTransId,
      serviceId: formServiceId,
      secretKey,
      merchantTransId,
      merchantPrepareId,
      amount,
      action,
      signTime,
      signString,
    })
  ) {
    return NextResponse.json({ error: -1, error_note: 'SIGN CHECK FAILED!' });
  }

  const db = readDb();
  const order = db.orders.find((o) => o.orderNumber === merchantTransId);
  if (!order) {
    return NextResponse.json({ error: -5, error_note: 'Order does not exist' });
  }

  if (action === '1') {
    order.paymentStatus = 'paid';
    order.status = 'confirmed';
    order.updatedAt = new Date().toISOString();
    writeDb(db);
  }

  return NextResponse.json({
    click_trans_id: clickTransId,
    merchant_trans_id: merchantTransId,
    merchant_prepare_id: order.id,
    merchant_confirm_id: order.id,
    error: 0,
    error_note: 'Success',
  });
}
