import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import { requireAdmin } from '@/lib/server-context';

export async function GET(req: NextRequest) {
  const check = requireAdmin(req, 'reports:export');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const type = req.nextUrl.searchParams.get('type') || 'sales';
  const format = req.nextUrl.searchParams.get('format') || 'csv';
  const { db } = check.auth;

  let rows: Array<Record<string, string | number>> = [];
  if (type === 'inventory') {
    rows = db.products.flatMap((p) =>
      p.variants.map((v) => ({
        SKU: v.skuVariant,
        Product: p.name.en,
        Brand: p.brand,
        Size: v.size,
        Color: v.color,
        Stock: v.stock,
        Price: p.price,
        CostPrice: p.costPrice,
      }))
    );
  } else if (type === 'finance') {
    rows = db.expenses.map((e) => ({
      ID: e.id,
      Category: e.category,
      Amount: e.amount,
      Description: e.description,
      Date: e.incurredAt,
    }));
  } else if (type === 'audit') {
    rows = db.auditLogs.map((l) => ({
      Date: l.createdAt,
      Admin: l.adminName,
      TelegramID: l.adminTelegramId,
      Action: l.action,
      Entity: l.entityType,
    }));
  } else {
    rows = db.orders.map((o) => ({
      OrderNumber: o.orderNumber,
      Customer: o.customerName,
      Phone: o.customerPhone,
      Status: o.status,
      Payment: o.paymentMethod,
      Total: o.totalAmount,
      Date: o.createdAt,
    }));
  }

  if (format === 'xlsx') {
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, type.toUpperCase());
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${type}-report.xlsx"`,
      },
    });
  }

  if (format === 'pdf') {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`LUXURY FASHION — ${type.toUpperCase()} REPORT`, 15, 20);
    doc.setFontSize(9);
    let y = 32;
    for (const row of rows.slice(0, 35)) {
      doc.text(Object.values(row).join(' | ').slice(0, 95), 15, y);
      y += 6;
    }
    const buf = Buffer.from(doc.output('arraybuffer'));
    return new NextResponse(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${type}-report.pdf"`,
      },
    });
  }

  // CSV default
  const headers = rows[0] ? Object.keys(rows[0]) : ['Empty'];
  const csvLines = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')),
  ];
  return new NextResponse(csvLines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${type}-report.csv"`,
    },
  });
}
