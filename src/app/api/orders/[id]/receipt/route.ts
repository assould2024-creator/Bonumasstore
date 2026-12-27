import { NextRequest, NextResponse } from 'next/server';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { resolveAuthContext } from '@/lib/server-context';
import { formatPrice } from '@/lib/format';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const auth = resolveAuthContext(req);
  const order = auth.db.orders.find((o) => o.id === id || o.orderNumber === id);

  if (!order) {
    return NextResponse.json({ ok: false, error: 'Order not found' }, { status: 404 });
  }

  const isOwner = auth.user && order.userId === auth.user.id;
  const isAdmin = Boolean(auth.admin);
  if (!isOwner && !isAdmin) {
    return NextResponse.json({ ok: false, error: 'Forbidden' }, { status: 403 });
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const verifyUrl = `${appUrl}/api/orders/${order.id}?qr=${order.qrToken}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 240, margin: 1 });

  const format = req.nextUrl.searchParams.get('format');
  if (format === 'pdf') {
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(auth.db.settings.storeName, 20, 20);
    doc.setFontSize(11);
    doc.text(`Electronic Receipt #${order.orderNumber}`, 20, 30);
    doc.text(`Status: ${order.status.toUpperCase()}`, 20, 37);
    doc.text(`Customer: ${order.customerName} (${order.customerPhone})`, 20, 44);
    doc.text(`Address: ${order.address}`, 20, 51);

    let y = 65;
    doc.text('Items:', 20, y);
    y += 8;
    for (const item of order.items) {
      doc.text(
        `- ${item.productName} [${item.size}/${item.color}] x${item.quantity} = ${formatPrice(item.totalPrice)}`,
        22,
        y
      );
      y += 7;
    }

    y += 6;
    doc.text(`Subtotal: ${formatPrice(order.subtotal)}`, 20, y);
    y += 7;
    doc.text(`Discount: -${formatPrice(order.discountAmount + order.bonusUsed + order.giftCardUsed)}`, 20, y);
    y += 7;
    doc.text(`Delivery: ${formatPrice(order.deliveryFee)}`, 20, y);
    y += 8;
    doc.setFontSize(13);
    doc.text(`TOTAL: ${formatPrice(order.totalAmount)}`, 20, y);

    doc.addImage(qrDataUrl, 'PNG', 145, 20, 45, 45);
    const pdfBuffer = Buffer.from(doc.output('arraybuffer'));
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="receipt-${order.orderNumber}.pdf"`,
      },
    });
  }

  return NextResponse.json({
    ok: true,
    receipt: {
      storeName: auth.db.settings.storeName,
      orderNumber: order.orderNumber,
      status: order.status,
      verifyUrl,
      qrDataUrl,
      items: order.items,
      subtotal: order.subtotal,
      discountAmount: order.discountAmount,
      bonusUsed: order.bonusUsed,
      giftCardUsed: order.giftCardUsed,
      deliveryFee: order.deliveryFee,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt,
    },
  });
}
