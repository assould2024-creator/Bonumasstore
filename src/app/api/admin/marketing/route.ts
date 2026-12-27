import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-context';
import { logAdminAudit, writeDb } from '@/lib/db';
import { sendTelegramMessage } from '@/lib/telegram-notify';

export async function GET(req: NextRequest) {
  const check = requireAdmin(req, 'marketing:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { db } = check.auth;
  return NextResponse.json({
    ok: true,
    banners: db.banners,
    promoCodes: db.promoCodes,
    flashSales: db.flashSales,
    giftCards: db.giftCards,
    campaigns: db.campaigns,
    settings: db.settings,
  });
}

export async function POST(req: NextRequest) {
  const check = requireAdmin(req, 'marketing:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const body = (await req.json()) as {
    entity: 'promo' | 'flash_sale' | 'banner' | 'gift_card' | 'campaign' | 'settings';
    payload: Record<string, unknown>;
  };

  const { db, admin } = check.auth;

  if (body.entity === 'promo') {
    const p = body.payload;
    const promo = {
      id: `promo-${Date.now()}`,
      code: String(p.code || '').toUpperCase(),
      discountType: (p.discountType as 'fixed' | 'percentage') || 'percentage',
      discountValue: Number(p.discountValue || 10),
      minOrderAmount: Number(p.minOrderAmount || 0),
      usageLimit: p.usageLimit ? Number(p.usageLimit) : undefined,
      usedCount: 0,
      perCustomerLimit: Number(p.perCustomerLimit || 1),
      expiresAt: p.expiresAt ? String(p.expiresAt) : undefined,
      isActive: true,
      createdAt: new Date().toISOString(),
    };
    db.promoCodes.unshift(promo);
    logAdminAudit(db, admin, 'CREATE_PROMO', 'promo_code', promo.id, { code: promo.code });
    writeDb(db);
    return NextResponse.json({ ok: true, promo }, { status: 201 });
  }

  if (body.entity === 'flash_sale') {
    const p = body.payload;
    const fs = {
      id: `flash-${Date.now()}`,
      title: (p.title as { uz: string; ru: string; en: string }) || {
        uz: 'Flash Sale',
        ru: 'Молниеносная распродажа',
        en: 'Flash Sale',
      },
      discountPercent: Number(p.discountPercent || 15),
      productIds: (p.productIds as string[]) || [],
      startsAt: String(p.startsAt || new Date().toISOString()),
      endsAt: String(p.endsAt || new Date(Date.now() + 24 * 3600 * 1000).toISOString()),
      isActive: true,
    };
    db.flashSales.unshift(fs);
    logAdminAudit(db, admin, 'CREATE_FLASH_SALE', 'flash_sale', fs.id, { discount: fs.discountPercent });
    writeDb(db);
    return NextResponse.json({ ok: true, flashSale: fs }, { status: 201 });
  }

  if (body.entity === 'gift_card') {
    const p = body.payload;
    const balance = Number(p.initialBalance || 500000);
    const gc = {
      id: `gc-${Date.now()}`,
      code: String(p.code || `LUX-${Math.random().toString(36).slice(2, 8).toUpperCase()}`),
      initialBalance: balance,
      currentBalance: balance,
      isActive: true,
      history: [{ id: `gch-${Date.now()}`, amount: balance, type: 'issue' as const, createdAt: new Date().toISOString() }],
      createdAt: new Date().toISOString(),
    };
    db.giftCards.unshift(gc);
    logAdminAudit(db, admin, 'CREATE_GIFT_CARD', 'gift_card', gc.id, { code: gc.code, balance });
    writeDb(db);
    return NextResponse.json({ ok: true, giftCard: gc }, { status: 201 });
  }

  if (body.entity === 'campaign') {
    const p = body.payload;
    const msg = p.message as { uz: string; ru: string; en: string };
    const optedInUsers = db.users.filter((u) => u.marketingOptIn && u.telegramId > 0);
    let sent = 0;
    for (const u of optedInUsers) {
      const text = msg[u.language] || msg.uz;
      const res = await sendTelegramMessage(u.telegramId, text);
      if (res.ok) sent += 1;
    }
    const camp = {
      id: `camp-${Date.now()}`,
      name: String(p.name || 'Campaign'),
      segment: (p.segment as 'all' | 'vip' | 'new' | 'inactive' | 'abandoned_cart') || 'all',
      message: msg,
      sentCount: sent,
      status: 'sent' as const,
      createdAt: new Date().toISOString(),
    };
    db.campaigns.unshift(camp);
    logAdminAudit(db, admin, 'SEND_CAMPAIGN', 'campaign', camp.id, { sent });
    writeDb(db);
    return NextResponse.json({ ok: true, campaign: camp });
  }

  if (body.entity === 'settings') {
    Object.assign(db.settings, body.payload);
    logAdminAudit(db, admin, 'UPDATE_SETTINGS', 'settings', '1', body.payload);
    writeDb(db);
    return NextResponse.json({ ok: true, settings: db.settings });
  }

  return NextResponse.json({ ok: false, error: 'Unsupported marketing entity' }, { status: 400 });
}
