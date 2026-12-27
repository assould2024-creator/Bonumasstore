import { NextRequest, NextResponse } from 'next/server';
import { readDb, writeDb } from '@/lib/db';
import { verifyPaymeBasicAuth } from '@/lib/security';

export async function POST(req: NextRequest) {
  const merchantId = process.env.PAYME_MERCHANT_ID || '';
  const secretKey = process.env.PAYME_SECRET_KEY || '';
  const body = (await req.json()) as {
    action?: string;
    orderId?: string;
    method?: string;
    params?: { id?: string; amount?: number; account?: { order_number?: string } };
    id?: number;
  };

  if (body.action === 'create_link') {
    const db = readDb();
    const order = db.orders.find((o) => o.id === body.orderId);
    if (!order) return NextResponse.json({ ok: false, error: 'Order not found' }, { status: 404 });

    if (!merchantId || !secretKey) {
      return NextResponse.json({
        ok: false,
        configured: false,
        error: 'Payme API credentials (PAYME_MERCHANT_ID, PAYME_SECRET_KEY) are not configured in .env.',
      }, { status: 503 });
    }

    const amountTiyin = Math.round(order.totalAmount * 100);
    const payload = Buffer.from(
      `m=${merchantId};ac.order_number=${order.orderNumber};a=${amountTiyin}`
    ).toString('base64');
    const host = process.env.PAYME_TEST_MODE === 'true' ? 'https://test.paycom.uz' : 'https://checkout.paycom.uz';
    return NextResponse.json({ ok: true, configured: true, checkoutUrl: `${host}/${payload}` });
  }

  // Payme Merchant JSON-RPC API
  if (!verifyPaymeBasicAuth(req.headers.get('authorization'), secretKey)) {
    return NextResponse.json({
      jsonrpc: '2.0',
      id: body.id ?? null,
      error: { code: -32504, message: 'Unauthorized' },
    });
  }

  const db = readDb();
  const orderNum = body.params?.account?.order_number;
  const order = db.orders.find((o) => o.orderNumber === orderNum);

  if (body.method === 'CheckPerformTransaction') {
    if (!order) {
      return NextResponse.json({
        jsonrpc: '2.0',
        id: body.id,
        error: { code: -31050, message: 'Order not found' },
      });
    }
    return NextResponse.json({ jsonrpc: '2.0', id: body.id, result: { allow: true } });
  }

  if (body.method === 'PerformTransaction' && order) {
    order.paymentStatus = 'paid';
    order.status = 'confirmed';
    order.updatedAt = new Date().toISOString();
    writeDb(db);
    return NextResponse.json({
      jsonrpc: '2.0',
      id: body.id,
      result: { transaction: order.id, perform_time: Date.now(), state: 2 },
    });
  }

  return NextResponse.json({
    jsonrpc: '2.0',
    id: body.id ?? null,
    result: { received: true },
  });
}
