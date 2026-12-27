import crypto from 'crypto';
import type {
  Admin,
  Language,
  Order,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  Product,
  User,
} from '@/types';
import {
  calculateVipLevel,
  getOrCreateLoyaltyAccount,
  writeDb,
  type StoreDatabase,
} from './db';

export interface ProductQueryFilters {
  q?: string;
  categoryId?: string;
  brand?: string;
  size?: string;
  color?: string;
  minPrice?: number;
  maxPrice?: number;
  onlyDiscount?: boolean;
  inStockOnly?: boolean;
  sort?: 'newest' | 'cheapest' | 'expensive' | 'best_selling' | 'popular';
  collection?: 'new' | 'trending' | 'best_sellers' | 'discounts' | 'recommended';
}

export function getEffectiveProductPrice(db: StoreDatabase, product: Product): {
  price: number;
  oldPrice?: number;
  discountPercent: number;
  flashSaleActive: boolean;
} {
  const now = Date.now();
  const activeFlash = db.flashSales.find(
    (fs) =>
      fs.isActive &&
      fs.productIds.includes(product.id) &&
      new Date(fs.startsAt).getTime() <= now &&
      new Date(fs.endsAt).getTime() >= now
  );

  if (activeFlash) {
    const base = product.oldPrice && product.oldPrice > product.price ? product.oldPrice : product.price;
    const discounted = Math.round(base * (1 - activeFlash.discountPercent / 100));
    return {
      price: discounted,
      oldPrice: base,
      discountPercent: activeFlash.discountPercent,
      flashSaleActive: true,
    };
  }

  return {
    price: product.price,
    oldPrice: product.oldPrice,
    discountPercent: product.discountPercent,
    flashSaleActive: false,
  };
}

export function searchProducts(db: StoreDatabase, filters: ProductQueryFilters = {}): Product[] {
  let list = db.products.filter((p) => p.isActive);

  if (filters.collection === 'new') list = list.filter((p) => p.isNewCollection);
  if (filters.collection === 'trending') list = list.filter((p) => p.isTrending);
  if (filters.collection === 'best_sellers') list = list.filter((p) => p.isBestSeller);
  if (filters.collection === 'recommended') list = list.filter((p) => p.isRecommended);
  if (filters.collection === 'discounts') {
    list = list.filter((p) => getEffectiveProductPrice(db, p).discountPercent > 0);
  }

  if (filters.categoryId && filters.categoryId !== 'all') {
    if (filters.categoryId === 'cat-new') {
      list = list.filter((p) => p.isNewCollection);
    } else if (filters.categoryId === 'cat-sale') {
      list = list.filter((p) => getEffectiveProductPrice(db, p).discountPercent > 0);
    } else {
      list = list.filter((p) => p.categoryId === filters.categoryId);
    }
  }

  if (filters.brand) {
    const b = filters.brand.toLowerCase();
    list = list.filter((p) => p.brand.toLowerCase() === b);
  }

  if (filters.size) {
    const s = filters.size.toLowerCase();
    list = list.filter((p) =>
      p.variants.some((v) => v.size.toLowerCase() === s && v.stock > 0)
    );
  }

  if (filters.color) {
    const c = filters.color.toLowerCase();
    list = list.filter((p) =>
      p.variants.some((v) => v.color.toLowerCase().includes(c))
    );
  }

  if (typeof filters.minPrice === 'number') {
    list = list.filter((p) => getEffectiveProductPrice(db, p).price >= filters.minPrice!);
  }

  if (typeof filters.maxPrice === 'number') {
    list = list.filter((p) => getEffectiveProductPrice(db, p).price <= filters.maxPrice!);
  }

  if (filters.onlyDiscount) {
    list = list.filter((p) => getEffectiveProductPrice(db, p).discountPercent > 0);
  }

  if (filters.inStockOnly) {
    list = list.filter((p) => p.variants.some((v) => v.stock > 0));
  }

  if (filters.q && filters.q.trim()) {
    const q = filters.q.trim().toLowerCase();
    list = list.filter((p) => {
      const cat = db.categories.find((c) => c.id === p.categoryId);
      const haystack = [
        p.name.uz,
        p.name.ru,
        p.name.en,
        p.description.uz,
        p.description.ru,
        p.description.en,
        p.brand,
        p.material,
        p.sku,
        cat?.name.uz || '',
        cat?.name.ru || '',
        cat?.name.en || '',
        ...p.variants.map((v) => v.color),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  switch (filters.sort) {
    case 'cheapest':
      list.sort((a, b) => getEffectiveProductPrice(db, a).price - getEffectiveProductPrice(db, b).price);
      break;
    case 'expensive':
      list.sort((a, b) => getEffectiveProductPrice(db, b).price - getEffectiveProductPrice(db, a).price);
      break;
    case 'best_selling':
      list.sort((a, b) => b.salesCount - a.salesCount);
      break;
    case 'popular':
      list.sort((a, b) => b.viewsCount - a.viewsCount);
      break;
    case 'newest':
    default:
      list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
  }

  return list;
}

export function validatePromoCode(
  db: StoreDatabase,
  code: string,
  subtotal: number,
  userId: string
): { valid: boolean; discountAmount: number; error?: string } {
  const promo = db.promoCodes.find(
    (p) => p.code.toUpperCase() === code.trim().toUpperCase()
  );
  if (!promo || !promo.isActive) {
    return { valid: false, discountAmount: 0, error: 'Promo code is invalid or inactive.' };
  }
  if (promo.expiresAt && new Date(promo.expiresAt).getTime() < Date.now()) {
    return { valid: false, discountAmount: 0, error: 'Promo code has expired.' };
  }
  if (promo.usageLimit && promo.usedCount >= promo.usageLimit) {
    return { valid: false, discountAmount: 0, error: 'Promo code usage limit reached.' };
  }
  if (subtotal < promo.minOrderAmount) {
    return {
      valid: false,
      discountAmount: 0,
      error: `Minimum order amount is ${promo.minOrderAmount} UZS.`,
    };
  }
  const userUses = db.orders.filter(
    (o) =>
      o.userId === userId &&
      o.promoCode?.toUpperCase() === promo.code.toUpperCase() &&
      o.status !== 'cancelled'
  ).length;
  if (userUses >= promo.perCustomerLimit) {
    return { valid: false, discountAmount: 0, error: 'Per-customer limit reached.' };
  }

  const discountAmount =
    promo.discountType === 'percentage'
      ? Math.round((subtotal * promo.discountValue) / 100)
      : Math.min(subtotal, promo.discountValue);

  return { valid: true, discountAmount };
}

export function createOrderTransaction(
  db: StoreDatabase,
  user: User,
  input: {
    customerName: string;
    customerPhone: string;
    address: string;
    latitude?: number;
    longitude?: number;
    note?: string;
    paymentMethod: PaymentMethod;
    receiptImageUrl?: string;
    deliveryZoneId?: string;
    promoCode?: string;
    useBonusAmount?: number;
    giftCardCode?: string;
    items?: Array<{ productId: string; variantId: string; quantity: number }>;
  }
): { ok: true; order: Order } | { ok: false; error: string } {
  const sourceItems =
    input.items && input.items.length > 0
      ? input.items
      : db.carts[user.id]?.items || [];

  if (sourceItems.length === 0) {
    return { ok: false, error: 'Cart is empty.' };
  }

  const orderItems: OrderItem[] = [];
  let subtotal = 0;

  // Validate stock first (atomic check before mutation)
  for (const item of sourceItems) {
    const product = db.products.find((p) => p.id === item.productId && p.isActive);
    if (!product) return { ok: false, error: `Product ${item.productId} not found.` };
    const variant = product.variants.find((v) => v.id === item.variantId);
    if (!variant) return { ok: false, error: `Variant ${item.variantId} not found.` };
    if (variant.stock < item.quantity) {
      return {
        ok: false,
        error: `Insufficient stock for ${product.name.en} (${variant.size} / ${variant.color}). Available: ${variant.stock}`,
      };
    }

    const effective = getEffectiveProductPrice(db, product);
    const lineTotal = effective.price * item.quantity;
    subtotal += lineTotal;

    orderItems.push({
      id: `oi-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      productId: product.id,
      variantId: variant.id,
      productName: product.name[user.language] || product.name.en,
      size: variant.size,
      color: variant.color,
      quantity: item.quantity,
      unitPrice: effective.price,
      costPrice: product.costPrice,
      totalPrice: lineTotal,
      imageUrl: product.images[0],
    });
  }

  // Promo discount
  let discountAmount = 0;
  let appliedPromo: string | undefined;
  if (input.promoCode) {
    const promoRes = validatePromoCode(db, input.promoCode, subtotal, user.id);
    if (!promoRes.valid) {
      return { ok: false, error: promoRes.error || 'Invalid promo code.' };
    }
    discountAmount = promoRes.discountAmount;
    appliedPromo = input.promoCode.trim().toUpperCase();
    const promoObj = db.promoCodes.find((p) => p.code.toUpperCase() === appliedPromo);
    if (promoObj) promoObj.usedCount += 1;
  }

  // Loyalty bonus
  const loyalty = getOrCreateLoyaltyAccount(db, user.id);
  let bonusUsed = 0;
  if (input.useBonusAmount && input.useBonusAmount > 0) {
    bonusUsed = Math.min(input.useBonusAmount, loyalty.balance, Math.max(0, subtotal - discountAmount));
    if (bonusUsed > 0) {
      loyalty.balance -= bonusUsed;
      loyalty.transactions.unshift({
        id: `ltx-${Date.now()}`,
        type: 'spend',
        amount: -bonusUsed,
        description: 'Redeemed at checkout',
        createdAt: new Date().toISOString(),
      });
    }
  }

  // Gift card
  let giftCardUsed = 0;
  let appliedGiftCard: string | undefined;
  if (input.giftCardCode) {
    const gc = db.giftCards.find(
      (g) => g.code.toUpperCase() === input.giftCardCode!.trim().toUpperCase() && g.isActive
    );
    if (!gc) return { ok: false, error: 'Invalid gift card code.' };
    if (gc.expiresAt && new Date(gc.expiresAt).getTime() < Date.now()) {
      return { ok: false, error: 'Gift card expired.' };
    }
    const remainingAfterDiscount = Math.max(0, subtotal - discountAmount - bonusUsed);
    giftCardUsed = Math.min(gc.currentBalance, remainingAfterDiscount);
    if (giftCardUsed > 0) {
      gc.currentBalance -= giftCardUsed;
      appliedGiftCard = gc.code;
      gc.history.unshift({
        id: `gch-${Date.now()}`,
        amount: -giftCardUsed,
        type: 'redeem',
        createdAt: new Date().toISOString(),
      });
    }
  }

  // Delivery fee
  const zone =
    db.deliveryZones.find((z) => z.id === input.deliveryZoneId && z.isActive) ||
    db.deliveryZones[0];
  const freeThreshold = zone?.freeDeliveryThreshold ?? db.settings.freeDeliveryLimit;
  const deliveryFee = subtotal >= freeThreshold ? 0 : (zone?.fee ?? 25000);

  const totalAmount = Math.max(
    0,
    subtotal - discountAmount - bonusUsed - giftCardUsed + deliveryFee
  );

  const now = new Date().toISOString();
  const orderNumber = `LX-${new Date().getFullYear().toString().slice(-2)}${String(
    db.orders.length + 1001
  )}`;

  // Deduct stock & log inventory transactions
  for (const oi of orderItems) {
    const product = db.products.find((p) => p.id === oi.productId)!;
    const variant = product.variants.find((v) => v.id === oi.variantId)!;
    variant.stock -= oi.quantity;
    product.salesCount += oi.quantity;
    db.inventoryTransactions.unshift({
      id: `itx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      variantId: variant.id,
      productId: product.id,
      productName: product.name.en,
      size: variant.size,
      color: variant.color,
      branchId: variant.branchId,
      transactionType: 'order_deduct',
      quantityChange: -oi.quantity,
      quantityAfter: variant.stock,
      unitCost: product.costPrice,
      referenceId: orderNumber,
      note: `Order ${orderNumber}`,
      createdAt: now,
    });
  }

  const order: Order = {
    id: `ord-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    orderNumber,
    userId: user.id,
    telegramId: user.telegramId,
    branchId: db.branches[0]?.id || 'branch-tas-01',
    deliveryZoneId: zone?.id,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    address: input.address,
    latitude: input.latitude,
    longitude: input.longitude,
    note: input.note,
    paymentMethod: input.paymentMethod,
    paymentStatus: 'pending',
    receiptImageUrl: input.receiptImageUrl,
    status: 'new',
    subtotal,
    discountAmount,
    promoCode: appliedPromo,
    bonusUsed,
    giftCardCode: appliedGiftCard,
    giftCardUsed,
    deliveryFee,
    totalAmount,
    qrToken: crypto.randomBytes(12).toString('hex'),
    items: orderItems,
    statusHistory: [{ status: 'new', note: 'Order placed', createdAt: now }],
    createdAt: now,
    updatedAt: now,
  };

  db.orders.unshift(order);
  db.deliveryAssignments.unshift({
    id: `del-${Date.now()}`,
    orderId: order.id,
    courierName: 'Tashkent Express Courier',
    courierPhone: '+998 90 100 20 30',
    status: 'assigned',
    estimatedDeliveryAt: new Date(
      Date.now() + (zone?.estimatedMinutes ?? 120) * 60000
    ).toISOString(),
    updatedAt: now,
  });

  // Update user stats
  user.ordersCount += 1;
  user.totalSpent += totalAmount;
  user.phone = user.phone || input.customerPhone;

  // Clear cart
  if (db.carts[user.id]) {
    db.carts[user.id].items = [];
    db.carts[user.id].promoCode = undefined;
  }

  writeDb(db);
  return { ok: true, order };
}

export function updateOrderStatus(
  db: StoreDatabase,
  orderId: string,
  newStatus: OrderStatus,
  admin?: Admin,
  note = ''
): { ok: true; order: Order } | { ok: false; error: string } {
  const order = db.orders.find((o) => o.id === orderId);
  if (!order) return { ok: false, error: 'Order not found.' };

  const previousStatus = order.status;
  order.status = newStatus;
  order.updatedAt = new Date().toISOString();
  order.statusHistory.unshift({
    status: newStatus,
    note: note || `Status changed to ${newStatus}`,
    changedByAdminId: admin?.id,
    createdAt: order.updatedAt,
  });

  // Restore inventory if cancelled
  if (newStatus === 'cancelled' && previousStatus !== 'cancelled') {
    for (const oi of order.items) {
      const product = db.products.find((p) => p.id === oi.productId);
      const variant = product?.variants.find((v) => v.id === oi.variantId);
      if (product && variant) {
        variant.stock += oi.quantity;
        product.salesCount = Math.max(0, product.salesCount - oi.quantity);
        db.inventoryTransactions.unshift({
          id: `itx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          variantId: variant.id,
          productId: product.id,
          productName: product.name.en,
          size: variant.size,
          color: variant.color,
          branchId: variant.branchId,
          transactionType: 'order_restore',
          quantityChange: oi.quantity,
          quantityAfter: variant.stock,
          unitCost: product.costPrice,
          referenceId: order.orderNumber,
          note: `Order ${order.orderNumber} cancelled`,
          adminName: admin?.name,
          createdAt: order.updatedAt,
        });
      }
    }
  }

  // Award loyalty points & referral reward when delivered
  if (newStatus === 'delivered' && previousStatus !== 'delivered') {
    order.paymentStatus = 'paid';
    const user = db.users.find((u) => u.id === order.userId);
    if (user) {
      const earnAmount = Math.round((order.totalAmount * db.settings.loyaltyEarnPercent) / 100);
      const loyalty = getOrCreateLoyaltyAccount(db, user.id);
      if (earnAmount > 0) {
        loyalty.balance += earnAmount;
        loyalty.lifetimeEarned += earnAmount;
        loyalty.vipLevel = calculateVipLevel(user.totalSpent);
        loyalty.transactions.unshift({
          id: `ltx-${Date.now()}`,
          type: 'earn',
          amount: earnAmount,
          orderId: order.id,
          description: `Cashback from order #${order.orderNumber}`,
          expiresAt: new Date(
            Date.now() + db.settings.loyaltyExpiryDays * 86400000
          ).toISOString(),
          createdAt: order.updatedAt,
        });
      }

      // Qualify referral if first delivered order
      const pendingRef = db.referrals.find(
        (r) => r.referredUserId === user.id && r.status === 'pending'
      );
      if (pendingRef) {
        pendingRef.status = 'rewarded';
        pendingRef.qualifyingOrderId = order.id;
        const referrerLoyalty = getOrCreateLoyaltyAccount(db, pendingRef.referrerUserId);
        referrerLoyalty.balance += pendingRef.rewardAmount;
        referrerLoyalty.lifetimeEarned += pendingRef.rewardAmount;
        referrerLoyalty.transactions.unshift({
          id: `ltx-ref-${Date.now()}`,
          type: 'referral_bonus',
          amount: pendingRef.rewardAmount,
          orderId: order.id,
          description: `Referral bonus for ${user.firstName}`,
          createdAt: order.updatedAt,
        });
      }
    }
  }

  writeDb(db);
  return { ok: true, order };
}

export function buildAiOutfit(
  db: StoreDatabase,
  style: Product['style'],
  budget: number,
  lang: Language
): {
  items: Product[];
  totalPrice: number;
  style: string;
  explanation: string;
} {
  const inStock = db.products.filter(
    (p) => p.isActive && p.variants.some((v) => v.stock > 0)
  );

  // Group into outfit slots: top, bottom, shoes, accessory/outerwear
  const topCats = new Set(['cat-tshirts', 'cat-shirts', 'cat-jackets', 'cat-sport', 'cat-men', 'cat-women']);
  const bottomCats = new Set(['cat-trousers', 'cat-jeans']);
  const shoeCats = new Set(['cat-shoes']);
  const accCats = new Set(['cat-acc', 'cat-bags']);

  const pickBest = (cats: Set<string>, remainingBudget: number, preferStyle: boolean) => {
    const candidates = inStock
      .filter((p) => cats.has(p.categoryId) && getEffectiveProductPrice(db, p).price <= remainingBudget)
      .sort((a, b) => {
        if (preferStyle) {
          const aMatch = a.style === style ? 1 : 0;
          const bMatch = b.style === style ? 1 : 0;
          if (aMatch !== bMatch) return bMatch - aMatch;
        }
        return getEffectiveProductPrice(db, a).price - getEffectiveProductPrice(db, b).price;
      });
    return candidates[0];
  };

  const selected: Product[] = [];
  let spent = 0;

  const top = pickBest(topCats, budget, true);
  if (top) {
    selected.push(top);
    spent += getEffectiveProductPrice(db, top).price;
  }

  const bottom = pickBest(bottomCats, budget - spent, true);
  if (bottom) {
    selected.push(bottom);
    spent += getEffectiveProductPrice(db, bottom).price;
  }

  const shoes = pickBest(shoeCats, budget - spent, true);
  if (shoes) {
    selected.push(shoes);
    spent += getEffectiveProductPrice(db, shoes).price;
  }

  const acc = pickBest(accCats, budget - spent, true);
  if (acc) {
    selected.push(acc);
    spent += getEffectiveProductPrice(db, acc).price;
  }

  const explanation =
    lang === 'ru'
      ? `Подобран готовый образ в стиле ${style} из ${selected.length} позиций в наличии на общую сумму ${spent.toLocaleString('en-US')} UZS.`
      : lang === 'en'
        ? `Curated a complete ${style} look from ${selected.length} in-stock pieces totaling ${spent.toLocaleString('en-US')} UZS.`
        : `${style} uslubida omborda mavjud ${selected.length} ta kiyimdan iborat to‘liq obraz yaratildi (jami ${spent.toLocaleString('en-US')} UZS).`;

  return {
    items: selected,
    totalPrice: spent,
    style,
    explanation,
  };
}
