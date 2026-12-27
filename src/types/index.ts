export type Language = 'uz' | 'ru' | 'en';
export type ThemeMode = 'light' | 'dark';

export type AdminRole =
  | 'SUPER_ADMIN'
  | 'MANAGER'
  | 'PRODUCT_ADMIN'
  | 'FINANCE_ADMIN'
  | 'MARKETING_ADMIN';

export type OrderStatus =
  | 'new'
  | 'confirmed'
  | 'processing'
  | 'ready'
  | 'shipping'
  | 'delivered'
  | 'cancelled'
  | 'return_requested';

export type PaymentMethod = 'cash' | 'click' | 'payme' | 'card';
export type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded';
export type VipLevel = 'Bronze' | 'Silver' | 'Gold' | 'Platinum';

export interface LocalizedText {
  uz: string;
  ru: string;
  en: string;
}

export interface User {
  id: string;
  telegramId: number;
  username?: string;
  firstName: string;
  lastName?: string;
  phone?: string;
  lastLatitude?: number;
  lastLongitude?: number;
  language: Language;
  theme: ThemeMode;
  marketingOptIn: boolean;
  abandonedCartOptIn: boolean;
  abandonedCartRemindersSent: number;
  referralCode: string;
  referredByUserId?: string;
  totalSpent: number;
  ordersCount: number;
  createdAt: string;
}

export interface Admin {
  id: string;
  telegramId: number;
  name: string;
  role: AdminRole;
  status: 'active' | 'blocked';
  isProtected: boolean;
  createdByAdminId?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  adminId?: string;
  adminTelegramId: number;
  adminName: string;
  action: string;
  entityType: string;
  entityId?: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface Category {
  id: string;
  slug: string;
  icon: string;
  imageUrl?: string;
  sortOrder: number;
  isActive: boolean;
  name: LocalizedText;
  description: LocalizedText;
}

export interface ProductVariant {
  id: string;
  productId: string;
  size: string;
  color: string;
  colorHex: string;
  skuVariant: string;
  stock: number;
  lowStockThreshold: number;
  branchId: string;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  categoryId: string;
  brand: string;
  price: number;
  oldPrice?: number;
  costPrice: number;
  discountPercent: number;
  material: string;
  style: 'Casual' | 'Classic' | 'Sport' | 'Streetwear' | 'Business' | 'Minimalist';
  isNewCollection: boolean;
  isTrending: boolean;
  isBestSeller: boolean;
  isRecommended: boolean;
  isActive: boolean;
  ratingAvg: number;
  reviewsCount: number;
  salesCount: number;
  viewsCount: number;
  name: LocalizedText;
  description: LocalizedText;
  images: string[];
  variants: ProductVariant[];
  createdAt: string;
}

export interface CartItem {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
}

export interface OrderItem {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  size: string;
  color: string;
  quantity: number;
  unitPrice: number;
  costPrice: number;
  totalPrice: number;
  imageUrl?: string;
}

export interface OrderStatusHistoryEntry {
  status: OrderStatus;
  note: string;
  changedByAdminId?: string;
  createdAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  telegramId: number;
  branchId: string;
  deliveryZoneId?: string;
  customerName: string;
  customerPhone: string;
  address: string;
  latitude?: number;
  longitude?: number;
  note?: string;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  receiptImageUrl?: string;
  status: OrderStatus;
  subtotal: number;
  discountAmount: number;
  promoCode?: string;
  bonusUsed: number;
  giftCardCode?: string;
  giftCardUsed: number;
  deliveryFee: number;
  totalAmount: number;
  qrToken: string;
  items: OrderItem[];
  statusHistory: OrderStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryZone {
  id: string;
  name: LocalizedText;
  fee: number;
  freeDeliveryThreshold: number;
  estimatedMinutes: number;
  isActive: boolean;
}

export interface DeliveryAssignment {
  id: string;
  orderId: string;
  courierName: string;
  courierPhone: string;
  status: 'assigned' | 'picked_up' | 'in_transit' | 'delivered' | 'failed';
  estimatedDeliveryAt?: string;
  deliveredAt?: string;
  notes?: string;
  updatedAt: string;
}

export interface PromoCode {
  id: string;
  code: string;
  discountType: 'fixed' | 'percentage';
  discountValue: number;
  minOrderAmount: number;
  usageLimit?: number;
  usedCount: number;
  perCustomerLimit: number;
  expiresAt?: string;
  isActive: boolean;
  createdAt: string;
}

export interface FlashSale {
  id: string;
  title: LocalizedText;
  discountPercent: number;
  productIds: string[];
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

export interface LoyaltyAccount {
  userId: string;
  balance: number;
  lifetimeEarned: number;
  vipLevel: VipLevel;
  transactions: Array<{
    id: string;
    type: 'earn' | 'spend' | 'expire' | 'referral_bonus' | 'adjustment';
    amount: number;
    orderId?: string;
    description: string;
    expiresAt?: string;
    createdAt: string;
  }>;
}

export interface ReferralRecord {
  id: string;
  referrerUserId: string;
  referredUserId: string;
  status: 'pending' | 'qualified' | 'rewarded';
  rewardAmount: number;
  qualifyingOrderId?: string;
  createdAt: string;
}

export interface GiftCard {
  id: string;
  code: string;
  initialBalance: number;
  currentBalance: number;
  ownerUserId?: string;
  expiresAt?: string;
  isActive: boolean;
  history: Array<{
    id: string;
    amount: number;
    type: 'issue' | 'redeem' | 'refund';
    orderId?: string;
    createdAt: string;
  }>;
  createdAt: string;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  orderId?: string;
  rating: number;
  comment: string;
  photos: string[];
  isVerifiedPurchase: boolean;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
}

export interface ReturnRequest {
  id: string;
  orderId: string;
  userId: string;
  type: 'return' | 'exchange';
  orderItemId?: string;
  requestedSize?: string;
  requestedColor?: string;
  reason: string;
  comment: string;
  images: string[];
  status: 'pending' | 'approved' | 'rejected' | 'completed' | 'refunded';
  adminNote?: string;
  createdAt: string;
}

export interface Banner {
  id: string;
  title: LocalizedText;
  subtitle: LocalizedText;
  imageUrl: string;
  linkUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface Campaign {
  id: string;
  name: string;
  segment: 'all' | 'vip' | 'new' | 'inactive' | 'abandoned_cart';
  message: LocalizedText;
  sentCount: number;
  status: 'draft' | 'scheduled' | 'sent';
  createdAt: string;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  managerName: string;
  isMain: boolean;
  isActive: boolean;
}

export interface Supplier {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  debtAmount: number;
  totalPurchased: number;
  payments: Array<{
    id: string;
    amount: number;
    paymentType: 'purchase' | 'payment';
    note: string;
    createdAt: string;
  }>;
  createdAt: string;
}

export interface InventoryTransaction {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  size: string;
  color: string;
  branchId: string;
  targetBranchId?: string;
  transactionType: 'stock_in' | 'stock_out' | 'order_deduct' | 'order_restore' | 'transfer' | 'adjustment';
  quantityChange: number;
  quantityAfter: number;
  unitCost: number;
  referenceId?: string;
  note: string;
  adminName?: string;
  createdAt: string;
}

export interface Expense {
  id: string;
  category: 'product_purchase' | 'delivery' | 'marketing' | 'salary' | 'rent' | 'other';
  amount: number;
  description: string;
  incurredAt: string;
  createdByAdminId?: string;
  createdAt: string;
}

export interface VirtualTryOnRecord {
  id: string;
  userId: string;
  productId: string;
  consentGiven: boolean;
  userImageUrl: string;
  resultImageUrl?: string;
  provider: string;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'deleted';
  expiresAt: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  currency: string;
  cardNumber: string;
  cardHolder: string;
  freeDeliveryLimit: number;
  loyaltyEarnPercent: number;
  loyaltyExpiryDays: number;
  referralRewardAmount: number;
  returnWindowDays: number;
  returnPolicy: LocalizedText;
  abandonedCartDelayMinutes: number;
  abandonedCartMaxReminders: number;
}
