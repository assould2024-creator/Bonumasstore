import crypto from 'crypto';
import { describe, expect, it } from 'vitest';
import { createInitialDatabase } from '@/lib/seed-data';
import {
  SUPER_ADMIN_TELEGRAM_ID,
  hasPermission,
  validateTelegramInitData,
} from '@/lib/telegram-auth';
import {
  buildAiOutfit,
  createOrderTransaction,
  searchProducts,
  updateOrderStatus,
  validatePromoCode,
} from '@/lib/store-service';
import { runShoppingAssistant } from '@/lib/ai-engine';
import { ensureSuperAdmin, getOrCreateLoyaltyAccount, getOrCreateUser } from '@/lib/db';
import { checkRateLimit, verifyClickSignature } from '@/lib/security';

function signTelegramInitData(user: Record<string, unknown>, botToken: string, authDate?: number): string {
  const params = new URLSearchParams();
  params.set('auth_date', String(authDate ?? Math.floor(Date.now() / 1000)));
  params.set('user', JSON.stringify(user));

  const entries = Array.from(params.entries()).sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');
  params.set('hash', hash);
  return params.toString();
}

describe('LUXURY FASHION Core Platform Tests', () => {
  it('validates Telegram WebApp initData HMAC-SHA256 and rejects tampered data', () => {
    const token = '123456:TEST_BOT_TOKEN';
    const initData = signTelegramInitData(
      { id: SUPER_ADMIN_TELEGRAM_ID, first_name: 'Founder' },
      token
    );

    const okRes = validateTelegramInitData(initData, token);
    expect(okRes.valid).toBe(true);
    expect(okRes.user?.id).toBe(SUPER_ADMIN_TELEGRAM_ID);

    const tampered = initData.replace('Founder', 'Hacker');
    const badRes = validateTelegramInitData(tampered, token);
    expect(badRes.valid).toBe(false);
  });

  it('enforces initial Super Admin 8682932384 and RBAC permissions', () => {
    const db = createInitialDatabase();
    const superAdmin = ensureSuperAdmin(db);
    expect(superAdmin.telegramId).toBe(8682932384);
    expect(superAdmin.role).toBe('SUPER_ADMIN');
    expect(superAdmin.isProtected).toBe(true);

    expect(hasPermission('SUPER_ADMIN', 'admins:manage')).toBe(true);
    expect(hasPermission('MANAGER', 'admins:manage')).toBe(false);
    expect(hasPermission('MANAGER', 'orders:manage')).toBe(true);
    expect(hasPermission('FINANCE_ADMIN', 'finance:manage')).toBe(true);
    expect(hasPermission('PRODUCT_ADMIN', 'inventory:manage')).toBe(true);
    expect(hasPermission('MARKETING_ADMIN', 'marketing:manage')).toBe(true);
  });

  it('supports search, multi-filter, and sorting on catalog', () => {
    const db = createInitialDatabase();
    const blackItems = searchProducts(db, { color: 'Black', inStockOnly: true, sort: 'cheapest' });
    expect(blackItems.length).toBeGreaterThan(0);
    for (let i = 1; i < blackItems.length; i++) {
      expect(blackItems[i].price).toBeGreaterThanOrEqual(blackItems[i - 1].price);
    }

    const searchRes = searchProducts(db, { q: 'Cashmere' });
    expect(searchRes.some((p) => p.id === 'prod-1')).toBe(true);
  });

  it('creates order transactionally, deducts stock, awards loyalty on delivery, and restores on cancel', () => {
    const db = createInitialDatabase();
    const user = getOrCreateUser(db, { telegramId: 555000111, firstName: 'Ali' });
    const prod = db.products[0];
    const variant = prod.variants[0];
    const initialStock = variant.stock;

    const promoCheck = validatePromoCode(db, 'LUXURY10', prod.price, user.id);
    expect(promoCheck.valid).toBe(true);

    const orderRes = createOrderTransaction(db, user, {
      customerName: 'Ali Valiyev',
      customerPhone: '+998901234567',
      address: 'Tashkent, Yunusobod',
      paymentMethod: 'cash',
      promoCode: 'LUXURY10',
      items: [{ productId: prod.id, variantId: variant.id, quantity: 2 }],
    });

    expect(orderRes.ok).toBe(true);
    if (!orderRes.ok) return;

    expect(variant.stock).toBe(initialStock - 2);
    expect(orderRes.order.qrToken.length).toBeGreaterThan(10);

    // Deliver -> awards loyalty points
    const delivRes = updateOrderStatus(db, orderRes.order.id, 'delivered');
    expect(delivRes.ok).toBe(true);
    const loyalty = getOrCreateLoyaltyAccount(db, user.id);
    expect(loyalty.balance).toBeGreaterThan(0);

    // Cancel another order -> restores stock
    const order2 = createOrderTransaction(db, user, {
      customerName: 'Ali Valiyev',
      customerPhone: '+998901234567',
      address: 'Tashkent',
      paymentMethod: 'cash',
      items: [{ productId: prod.id, variantId: variant.id, quantity: 1 }],
    });
    expect(order2.ok).toBe(true);
    if (order2.ok) {
      expect(variant.stock).toBe(initialStock - 3);
      updateOrderStatus(db, order2.order.id, 'cancelled');
      expect(variant.stock).toBe(initialStock - 2);
    }
  });

  it('builds AI outfit strictly from real in-stock products within budget', () => {
    const db = createInitialDatabase();
    const outfit = buildAiOutfit(db, 'Minimalist', 2500000, 'uz');
    expect(outfit.items.length).toBeGreaterThan(0);
    expect(outfit.totalPrice).toBeLessThanOrEqual(2500000);
  });

  it('runs AI Shopping Assistant against real catalog', async () => {
    const db = createInitialDatabase();
    const res = await runShoppingAssistant(db, {
      message: 'qora shim topib ber',
      language: 'uz',
    });
    expect(res.products.length).toBeGreaterThan(0);
    expect(res.toolsUsed).toContain('product_search');
  });

  it('verifies Click signature and rate limiter', () => {
    const secret = 'test-secret';
    const raw = '100' + '200' + secret + 'LX-1001' + '' + '500000' + '1' + '2026-12-27';
    const signString = crypto.createHash('md5').update(raw).digest('hex');

    expect(
      verifyClickSignature({
        clickTransId: '100',
        serviceId: '200',
        secretKey: secret,
        merchantTransId: 'LX-1001',
        amount: '500000',
        action: '1',
        signTime: '2026-12-27',
        signString,
      })
    ).toBe(true);

    const rl1 = checkRateLimit('test-ip', 2, 60000);
    const rl2 = checkRateLimit('test-ip', 2, 60000);
    const rl3 = checkRateLimit('test-ip', 2, 60000);
    expect(rl1.allowed).toBe(true);
    expect(rl2.allowed).toBe(true);
    expect(rl3.allowed).toBe(false);
  });
});
