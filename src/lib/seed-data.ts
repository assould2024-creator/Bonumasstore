import type {
  Admin,
  AuditLog,
  Banner,
  Branch,
  Campaign,
  Category,
  DeliveryAssignment,
  DeliveryZone,
  Expense,
  FlashSale,
  GiftCard,
  InventoryTransaction,
  LoyaltyAccount,
  Order,
  Product,
  PromoCode,
  ReferralRecord,
  ReturnRequest,
  Review,
  StoreSettings,
  Supplier,
  User,
  VirtualTryOnRecord,
} from '@/types';
import { SUPER_ADMIN_TELEGRAM_ID } from './telegram-auth';

export interface StoreDatabase {
  users: User[];
  admins: Admin[];
  auditLogs: AuditLog[];
  branches: Branch[];
  suppliers: Supplier[];
  categories: Category[];
  products: Product[];
  inventoryTransactions: InventoryTransaction[];
  carts: Record<string, { items: Array<{ id: string; productId: string; variantId: string; quantity: number }>; promoCode?: string; updatedAt: string }>;
  botCheckouts: Record<
    string,
    {
      step: 'phone' | 'location' | 'payment' | 'card_receipt';
      phone?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      paymentMethod?: 'cash' | 'click' | 'payme' | 'card';
      promoCode?: string;
      updatedAt: string;
    }
  >;
  wishlists: Record<string, string[]>;
  recentlyViewed: Record<string, Array<{ productId: string; viewedAt: string }>>;
  comparisons: Record<string, string[]>;
  restockSubscriptions: Array<{ id: string; userId: string; telegramId: number; productId: string; variantId?: string; notified: boolean; createdAt: string }>;
  deliveryZones: DeliveryZone[];
  orders: Order[];
  deliveryAssignments: DeliveryAssignment[];
  promoCodes: PromoCode[];
  flashSales: FlashSale[];
  loyaltyAccounts: Record<string, LoyaltyAccount>;
  referrals: ReferralRecord[];
  giftCards: GiftCard[];
  reviews: Review[];
  returnRequests: ReturnRequest[];
  banners: Banner[];
  campaigns: Campaign[];
  expenses: Expense[];
  virtualTryOns: VirtualTryOnRecord[];
  settings: StoreSettings;
}

export function createInitialDatabase(): StoreDatabase {
  const now = new Date().toISOString();
  const futureDate = new Date(Date.now() + 72 * 3600 * 1000).toISOString();
  const mainBranchId = 'branch-tas-01';

  const categories: Category[] = [
    { id: 'cat-men', slug: 'menswear', icon: 'User', sortOrder: 1, isActive: true, name: { uz: 'Erkaklar kiyimlari', ru: 'Мужская одежда', en: 'Menswear' }, description: { uz: 'Premium erkaklar kolleksiyasi', ru: 'Премиальная мужская коллекция', en: 'Tailored luxury menswear' } },
    { id: 'cat-women', slug: 'womenswear', icon: 'Sparkles', sortOrder: 2, isActive: true, name: { uz: 'Ayollar kiyimlari', ru: 'Женская одежда', en: 'Womenswear' }, description: { uz: 'Zamonaviy ayollar uslubi', ru: 'Современный женский стиль', en: 'Contemporary womenswear' } },
    { id: 'cat-kids', slug: 'kidswear', icon: 'Heart', sortOrder: 3, isActive: true, name: { uz: 'Bolalar kiyimlari', ru: 'Детская одежда', en: 'Kidswear' }, description: { uz: 'Qulay va sifatli bolalar kiyimlari', ru: 'Удобная и качественная детская одежда', en: 'Refined essentials for kids' } },
    { id: 'cat-tshirts', slug: 't-shirts', icon: 'Shirt', sortOrder: 4, isActive: true, name: { uz: 'Futbolkalar', ru: 'Футболки', en: 'T-Shirts' }, description: { uz: '100% organik paxta futbolkalar', ru: 'Футболки из 100% органического хлопка', en: 'Heavyweight organic cotton tees' } },
    { id: 'cat-shirts', slug: 'shirts-dresses', icon: 'Scissors', sortOrder: 5, isActive: true, name: { uz: 'Ko‘ylaklar', ru: 'Рубашки и платья', en: 'Shirts & Dresses' }, description: { uz: 'Klassik va kechki ko‘ylaklar', ru: 'Классические рубашки и платья', en: 'Tailored shirts & evening dresses' } },
    { id: 'cat-trousers', slug: 'trousers', icon: 'Layers', sortOrder: 6, isActive: true, name: { uz: 'Shimlar', ru: 'Брюки', en: 'Trousers' }, description: { uz: 'Klassik va keng bichimli shimlar', ru: 'Классические и свободные брюки', en: 'Pleated and tailored trousers' } },
    { id: 'cat-jeans', slug: 'jeans', icon: 'Tag', sortOrder: 7, isActive: true, name: { uz: 'Jinsilar', ru: 'Джинсы', en: 'Jeans' }, description: { uz: 'Yapon denimi va zamonaviy bichim', ru: 'Японский деним и современный крой', en: 'Selvedge & structured denim' } },
    { id: 'cat-jackets', slug: 'jackets', icon: 'Shield', sortOrder: 8, isActive: true, name: { uz: 'Kurtkalar', ru: 'Куртки и пальто', en: 'Jackets & Coats' }, description: { uz: 'Jun paltolar va charm kurtkalar', ru: 'Шерстяные пальто и кожаные куртки', en: 'Wool overcoats & leather outerwear' } },
    { id: 'cat-sport', slug: 'sportswear', icon: 'Activity', sortOrder: 9, isActive: true, name: { uz: 'Sport kiyimlari', ru: 'Спортивная одежда', en: 'Sportswear' }, description: { uz: 'Texnologik sport to‘plamlari', ru: 'Технологичная спортивная одежда', en: 'Performance & athleisure' } },
    { id: 'cat-shoes', slug: 'footwear', icon: 'Footprints', sortOrder: 10, isActive: true, name: { uz: 'Oyoq kiyimlari', ru: 'Обувь', en: 'Footwear' }, description: { uz: 'Italiya charmidan oyoq kiyimlar', ru: 'Обувь из итальянской кожи', en: 'Italian leather sneakers & boots' } },
    { id: 'cat-bags', slug: 'bags', icon: 'ShoppingBag', sortOrder: 11, isActive: true, name: { uz: 'Sumkalar', ru: 'Сумки', en: 'Bags' }, description: { uz: 'Minimalist charm sumkalar', ru: 'Минималистичные кожаные сумки', en: 'Architectural leather bags' } },
    { id: 'cat-acc', slug: 'accessories', icon: 'Watch', sortOrder: 12, isActive: true, name: { uz: 'Aksessuarlar', ru: 'Аксессуары', en: 'Accessories' }, description: { uz: 'Kamarlar, ko‘zoynaklar va sharflar', ru: 'Ремни, очки и шарфы', en: 'Belts, eyewear & cashmere scarves' } },
    { id: 'cat-new', slug: 'new-collection', icon: 'Star', sortOrder: 13, isActive: true, name: { uz: 'Yangi kolleksiya', ru: 'Новая коллекция', en: 'New Collection' }, description: { uz: 'Mavsumning eng so‘nggi modellari', ru: 'Главные новинки сезона', en: 'Latest seasonal arrivals' } },
    { id: 'cat-sale', slug: 'discounts', icon: 'Percent', sortOrder: 14, isActive: true, name: { uz: 'Chegirmalar', ru: 'Скидки', en: 'Discounts' }, description: { uz: 'Maxsus narxlardagi premium kiyimlar', ru: 'Премиальные модели по спеццене', en: 'Curated private sale pieces' } },
  ];

  const products: Product[] = [
    {
      id: 'prod-1',
      sku: 'LX-COAT-001',
      slug: 'cashmere-double-breasted-overcoat',
      categoryId: 'cat-jackets',
      brand: 'LUXURY ATELIER',
      price: 1850000,
      oldPrice: 2200000,
      costPrice: 980000,
      discountPercent: 16,
      material: '80% Virgin Wool, 20% Cashmere',
      style: 'Classic',
      isNewCollection: true,
      isTrending: true,
      isBestSeller: true,
      isRecommended: true,
      isActive: true,
      ratingAvg: 5.0,
      reviewsCount: 0,
      salesCount: 0,
      viewsCount: 0,
      name: {
        uz: 'Kashmir Ikki Bortli Palto',
        ru: 'Двубортное пальто из кашемира',
        en: 'Cashmere Double-Breasted Overcoat',
      },
      description: {
        uz: 'Italiya jun va kashmiridan tikilgan, mukammal bichimli klassik palto. Sovuq kunlar uchun issiq va nafis tanlov.',
        ru: 'Классическое двубортное пальто из итальянской шерсти и кашемира с идеальной посадкой.',
        en: 'Impeccably tailored overcoat crafted from Italian virgin wool and cashmere blend.',
      },
      images: [
        'https://images.unsplash.com/photo-1539533018447-63fcce2678e3?auto=format&fit=crop&w=900&q=85',
        'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-1-m-blk', productId: 'prod-1', size: 'M', color: 'Black', colorHex: '#111111', skuVariant: 'LX-COAT-001-M-BLK', stock: 8, lowStockThreshold: 3, branchId: mainBranchId },
        { id: 'var-1-l-blk', productId: 'prod-1', size: 'L', color: 'Black', colorHex: '#111111', skuVariant: 'LX-COAT-001-L-BLK', stock: 6, lowStockThreshold: 3, branchId: mainBranchId },
        { id: 'var-1-m-cml', productId: 'prod-1', size: 'M', color: 'Camel', colorHex: '#C19A6B', skuVariant: 'LX-COAT-001-M-CML', stock: 4, lowStockThreshold: 3, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-2',
      sku: 'LX-TEE-002',
      slug: 'heavyweight-supima-tee-white',
      categoryId: 'cat-t-shirts'.replace('t-shirts', 'tshirts'),
      brand: 'ATELIER NORD',
      price: 290000,
      oldPrice: 350000,
      costPrice: 120000,
      discountPercent: 17,
      material: '100% Supima Cotton (280 GSM)',
      style: 'Minimalist',
      isNewCollection: true,
      isTrending: true,
      isBestSeller: true,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.8,
      reviewsCount: 1,
      salesCount: 95,
      viewsCount: 540,
      name: {
        uz: 'Oq Supima Paxta Futbolka',
        ru: 'Белая футболка из хлопка Supima',
        en: 'Heavyweight Supima Cotton Tee',
      },
      description: {
        uz: '280 GSM zichlikdagi premium Supima paxta futbolkasi. Har qanday obraz uchun asosiy va qulay tanlov.',
        ru: 'Плотная футболка 280 GSM из премиального хлопка Supima. Идеальная база для любого образа.',
        en: 'Architectural boxy-fit tee knitted from 280 GSM long-staple Supima cotton.',
      },
      images: [
        'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85',
        'https://images.unsplash.com/photo-1583743814966-8936f5b7be1a?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-2-s-wht', productId: 'prod-2', size: 'S', color: 'White', colorHex: '#F7F7F5', skuVariant: 'LX-TEE-002-S-WHT', stock: 15, lowStockThreshold: 5, branchId: mainBranchId },
        { id: 'var-2-m-wht', productId: 'prod-2', size: 'M', color: 'White', colorHex: '#F7F7F5', skuVariant: 'LX-TEE-002-M-WHT', stock: 22, lowStockThreshold: 5, branchId: mainBranchId },
        { id: 'var-2-l-blk', productId: 'prod-2', size: 'L', color: 'Black', colorHex: '#111111', skuVariant: 'LX-TEE-002-L-BLK', stock: 12, lowStockThreshold: 5, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-3',
      sku: 'LX-TRS-003',
      slug: 'pleated-tailored-wool-trousers',
      categoryId: 'cat-trousers',
      brand: 'MILANO NOIR',
      price: 540000,
      oldPrice: 680000,
      costPrice: 270000,
      discountPercent: 21,
      material: '70% Merino Wool, 28% Viscose, 2% Elastane',
      style: 'Business',
      isNewCollection: true,
      isTrending: true,
      isBestSeller: false,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.9,
      reviewsCount: 1,
      salesCount: 64,
      viewsCount: 410,
      name: {
        uz: 'Qora Klassik Jun Shim',
        ru: 'Чёрные классические шерстяные брюки',
        en: 'Pleated Tailored Wool Trousers',
      },
      description: {
        uz: 'Ofis va kechki tadbirlar uchun mos, nafas oluvchi merinos junidan tikilgan zamonaviy shim.',
        ru: 'Элегантные брюки со складками из дышащей мериносовой шерсти для офиса и вечерних выходов.',
        en: 'Single-pleat tailored trousers crafted in breathable stretch merino wool.',
      },
      images: [
        'https://images.unsplash.com/photo-1594938298603-c8148c4dae35?auto=format&fit=crop&w=900&q=85',
        'https://images.unsplash.com/photo-1473966968600-fa801b869a1a?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-3-m-blk', productId: 'prod-3', size: 'M', color: 'Black', colorHex: '#111111', skuVariant: 'LX-TRS-003-M-BLK', stock: 10, lowStockThreshold: 4, branchId: mainBranchId },
        { id: 'var-3-l-blk', productId: 'prod-3', size: 'L', color: 'Black', colorHex: '#111111', skuVariant: 'LX-TRS-003-L-BLK', stock: 9, lowStockThreshold: 4, branchId: mainBranchId },
        { id: 'var-3-m-chr', productId: 'prod-3', size: 'M', color: 'Charcoal', colorHex: '#36393F', skuVariant: 'LX-TRS-003-M-CHR', stock: 7, lowStockThreshold: 4, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-4',
      sku: 'LX-SNK-004',
      slug: 'minimalist-italian-leather-sneakers',
      categoryId: 'cat-shoes',
      brand: 'VERONA STUDIO',
      price: 890000,
      oldPrice: 1050000,
      costPrice: 440000,
      discountPercent: 15,
      material: '100% Full-Grain Italian Calfskin',
      style: 'Minimalist',
      isNewCollection: false,
      isTrending: true,
      isBestSeller: true,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.9,
      reviewsCount: 1,
      salesCount: 78,
      viewsCount: 620,
      name: {
        uz: 'Oq Italiya Charm Krossovkasi',
        ru: 'Белые кожаные кроссовки Verona',
        en: 'Minimalist Italian Leather Sneakers',
      },
      description: {
        uz: 'Qo‘lda tikilgan sof Italiya charmi va yengil Margom tagligi. Minimalist va hashamatli ko‘rinish.',
        ru: 'Кроссовки ручной работы из мягкой итальянской телячьей кожи на подошве Margom.',
        en: 'Handcrafted in Italy from supple full-grain calfskin with tonal Margom cupsole.',
      },
      images: [
        'https://images.unsplash.com/photo-1549298916-b41d501d3772?auto=format&fit=crop&w=900&q=85',
        'https://images.unsplash.com/photo-1560769629-975ec94e6a86?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-4-41-wht', productId: 'prod-4', size: '41', color: 'White', colorHex: '#FFFFFF', skuVariant: 'LX-SNK-004-41-WHT', stock: 5, lowStockThreshold: 3, branchId: mainBranchId },
        { id: 'var-4-42-wht', productId: 'prod-4', size: '42', color: 'White', colorHex: '#FFFFFF', skuVariant: 'LX-SNK-004-42-WHT', stock: 8, lowStockThreshold: 3, branchId: mainBranchId },
        { id: 'var-4-43-blk', productId: 'prod-4', size: '43', color: 'Black', colorHex: '#111111', skuVariant: 'LX-SNK-004-43-BLK', stock: 4, lowStockThreshold: 3, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-5',
      sku: 'LX-DRS-005',
      slug: 'silk-midi-slip-dress',
      categoryId: 'cat-women',
      brand: 'LUXURY ATELIER',
      price: 1150000,
      oldPrice: 1390000,
      costPrice: 560000,
      discountPercent: 17,
      material: '100% Mulberry Silk (22 Momme)',
      style: 'Classic',
      isNewCollection: true,
      isTrending: true,
      isBestSeller: false,
      isRecommended: true,
      isActive: true,
      ratingAvg: 5.0,
      reviewsCount: 1,
      salesCount: 33,
      viewsCount: 290,
      name: {
        uz: 'Shoyi Kechki Midi Ko‘ylak',
        ru: 'Шёлковое платье миди',
        en: 'Mulberry Silk Midi Dress',
      },
      description: {
        uz: 'Tabiiy shoyidan tikilgan nafis midi ko‘ylak. Kechki tadbirlar va maxsus uchrashuvlar uchun.',
        ru: 'Изысканное платье миди из натурального шёлка малберри для особых вечеров.',
        en: 'Bias-cut midi dress in luminous 22-momme mulberry silk.',
      },
      images: [
        'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&w=900&q=85',
        'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-5-s-chm', productId: 'prod-5', size: 'S', color: 'Champagne', colorHex: '#E8D5B7', skuVariant: 'LX-DRS-005-S-CHM', stock: 6, lowStockThreshold: 2, branchId: mainBranchId },
        { id: 'var-5-m-blk', productId: 'prod-5', size: 'M', color: 'Black', colorHex: '#111111', skuVariant: 'LX-DRS-005-M-BLK', stock: 5, lowStockThreshold: 2, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-6',
      sku: 'LX-BAG-006',
      slug: 'architectural-leather-tote',
      categoryId: 'cat-bags',
      brand: 'VERONA STUDIO',
      price: 1290000,
      costPrice: 610000,
      discountPercent: 0,
      material: '100% Pebbled Calf Leather',
      style: 'Minimalist',
      isNewCollection: true,
      isTrending: false,
      isBestSeller: true,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.8,
      reviewsCount: 1,
      salesCount: 29,
      viewsCount: 245,
      name: {
        uz: 'Minimalist Charm Tote Sumka',
        ru: 'Минималистичная кожаная сумка-тоут',
        en: 'Architectural Leather Tote',
      },
      description: {
        uz: 'Kundalik va ishbilarmonlik uslubi uchun qulay, sof charmdan tayyorlangan zamonaviy sumka.',
        ru: 'Структурированная сумка-тоут из зернистой телячьей кожи с отделением для ноутбука.',
        en: 'Structured calfskin tote with suede interior and brushed gold hardware.',
      },
      images: [
        'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=900&q=85',
        'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-6-os-blk', productId: 'prod-6', size: 'One Size', color: 'Black', colorHex: '#111111', skuVariant: 'LX-BAG-006-OS-BLK', stock: 9, lowStockThreshold: 3, branchId: mainBranchId },
        { id: 'var-6-os-esp', productId: 'prod-6', size: 'One Size', color: 'Espresso', colorHex: '#4A3228', skuVariant: 'LX-BAG-006-OS-ESP', stock: 5, lowStockThreshold: 3, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-7',
      sku: 'LX-JNS-007',
      slug: 'selvedge-straight-denim',
      categoryId: 'cat-jeans',
      brand: 'MILANO NOIR',
      price: 620000,
      oldPrice: 740000,
      costPrice: 290000,
      discountPercent: 16,
      material: '100% Japanese Selvedge Denim (13.5 oz)',
      style: 'Streetwear',
      isNewCollection: false,
      isTrending: true,
      isBestSeller: true,
      isRecommended: false,
      isActive: true,
      ratingAvg: 4.7,
      reviewsCount: 0,
      salesCount: 51,
      viewsCount: 380,
      name: {
        uz: 'Yapon Denimi To‘g‘ri Bichimli Jinsi',
        ru: 'Прямые джинсы из японского денима',
        en: 'Japanese Selvedge Straight Jeans',
      },
      description: {
        uz: 'Mustahkam va qulay 13.5 oz yapon denimidan tikilgan klassik to‘g‘ri bichimli jinsi.',
        ru: 'Классические прямые джинсы из японского селвидж-денима плотностью 13.5 унций.',
        en: 'Straight-leg selvedge denim woven in Okayama with antique silver rivets.',
      },
      images: [
        'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=900&q=85',
        'https://images.unsplash.com/photo-1604176354204-9268737828e4?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-7-31-ind', productId: 'prod-7', size: '31', color: 'Indigo', colorHex: '#1F305E', skuVariant: 'LX-JNS-007-31-IND', stock: 11, lowStockThreshold: 4, branchId: mainBranchId },
        { id: 'var-7-32-ind', productId: 'prod-7', size: '32', color: 'Indigo', colorHex: '#1F305E', skuVariant: 'LX-JNS-007-32-IND', stock: 14, lowStockThreshold: 4, branchId: mainBranchId },
        { id: 'var-7-33-blk', productId: 'prod-7', size: '33', color: 'Washed Black', colorHex: '#242526', skuVariant: 'LX-JNS-007-33-BLK', stock: 6, lowStockThreshold: 4, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-8',
      sku: 'LX-SPT-008',
      slug: 'tech-fleece-track-set',
      categoryId: 'cat-sport',
      brand: 'ATELIER NORD',
      price: 780000,
      oldPrice: 920000,
      costPrice: 380000,
      discountPercent: 15,
      material: '75% Organic Cotton, 25% Recycled Poly Tech',
      style: 'Sport',
      isNewCollection: true,
      isTrending: true,
      isBestSeller: false,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.8,
      reviewsCount: 0,
      salesCount: 39,
      viewsCount: 270,
      name: {
        uz: 'Premium Tech Sport Kostyumi',
        ru: 'Премиальный спортивный костюм Tech',
        en: 'Atelier Tech Fleece Tracksuit',
      },
      description: {
        uz: 'Mashg‘ulotlar va kundalik sayrlar uchun yengil, issiqlikni saqlovchi zamonaviy sport to‘plami.',
        ru: 'Лёгкий и тёплый спортивный костюм для тренировок и повседневного городского стиля.',
        en: 'Double-knit technical fleece hoodie and tapered joggers for elevated athleisure.',
      },
      images: [
        'https://images.unsplash.com/photo-1556906781-9a412961c28c?auto=format&fit=crop&w=900&q=85',
        'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-8-m-gry', productId: 'prod-8', size: 'M', color: 'Heather Grey', colorHex: '#8E9297', skuVariant: 'LX-SPT-008-M-GRY', stock: 10, lowStockThreshold: 3, branchId: mainBranchId },
        { id: 'var-8-l-blk', productId: 'prod-8', size: 'L', color: 'Black', colorHex: '#111111', skuVariant: 'LX-SPT-008-L-BLK', stock: 7, lowStockThreshold: 3, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-9',
      sku: 'LX-ACC-009',
      slug: 'brushed-cashmere-scarf-belt-set',
      categoryId: 'cat-acc',
      brand: 'LUXURY ATELIER',
      price: 240000,
      costPrice: 95000,
      discountPercent: 0,
      material: '100% Inner Mongolian Cashmere',
      style: 'Classic',
      isNewCollection: false,
      isTrending: false,
      isBestSeller: true,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.9,
      reviewsCount: 0,
      salesCount: 68,
      viewsCount: 215,
      name: {
        uz: 'Kashmir Sharf va Charm Kamar',
        ru: 'Кашемировый шарф и кожаный ремень',
        en: 'Brushed Cashmere Scarf',
      },
      description: {
        uz: 'Har qanday palto yoki kostyumga hashamatli urg‘u beruvchi sof kashmir aksessuar.',
        ru: 'Мягкий шарф из 100% кашемира, который идеально дополнит пальто или деловой костюм.',
        en: 'Featherlight brushed cashmere scarf finished with hand-twisted fringes.',
      },
      images: [
        'https://images.unsplash.com/photo-1520903920243-00d872a2d1c9?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-9-os-blk', productId: 'prod-9', size: 'One Size', color: 'Black', colorHex: '#111111', skuVariant: 'LX-ACC-009-OS-BLK', stock: 18, lowStockThreshold: 5, branchId: mainBranchId },
        { id: 'var-9-os-snd', productId: 'prod-9', size: 'One Size', color: 'Sand', colorHex: '#D6C7B2', skuVariant: 'LX-ACC-009-OS-SND', stock: 12, lowStockThreshold: 5, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-10',
      sku: 'LX-SHRT-010',
      slug: 'egyptian-cotton-poplin-shirt',
      categoryId: 'cat-shirts',
      brand: 'MILANO NOIR',
      price: 450000,
      oldPrice: 520000,
      costPrice: 195000,
      discountPercent: 13,
      material: '100% Egyptian Giza Cotton',
      style: 'Business',
      isNewCollection: true,
      isTrending: false,
      isBestSeller: true,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.8,
      reviewsCount: 0,
      salesCount: 44,
      viewsCount: 280,
      name: {
        uz: 'Misr Paxtasi Klassik Ko‘ylak',
        ru: 'Классическая рубашка из египетского хлопка',
        en: 'Egyptian Cotton Poplin Shirt',
      },
      description: {
        uz: 'Silliq va nafas oluvchi Misr paxtasidan tikilgan mukammal oq ko‘ylak.',
        ru: 'Безупречная рубашка из гладкого египетского поплина с перламутровыми пуговицами.',
        en: 'Crisp Giza cotton poplin shirt with mother-of-pearl buttons.',
      },
      images: [
        'https://images.unsplash.com/photo-1602810318383-e386cc2a3ccf?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-10-m-wht', productId: 'prod-10', size: 'M', color: 'White', colorHex: '#FFFFFF', skuVariant: 'LX-SHRT-010-M-WHT', stock: 14, lowStockThreshold: 4, branchId: mainBranchId },
        { id: 'var-10-l-sky', productId: 'prod-10', size: 'L', color: 'Sky Blue', colorHex: '#B6CEE8', skuVariant: 'LX-SHRT-010-L-SKY', stock: 9, lowStockThreshold: 4, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-11',
      sku: 'LX-KID-011',
      slug: 'junior-merino-knit-cardigan',
      categoryId: 'cat-kids',
      brand: 'ATELIER NORD',
      price: 340000,
      costPrice: 155000,
      discountPercent: 0,
      material: '100% Extra-Fine Merino Wool',
      style: 'Casual',
      isNewCollection: true,
      isTrending: false,
      isBestSeller: false,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.9,
      reviewsCount: 0,
      salesCount: 21,
      viewsCount: 150,
      name: {
        uz: 'Bolalar Merinos Jun Kardigani',
        ru: 'Детский кардиган из мериносовой шерсти',
        en: 'Junior Merino Knit Cardigan',
      },
      description: {
        uz: 'Yumshoq va allergiya chaqirmaydigan tabiiy merinos junidan tikilgan bolalar kardigani.',
        ru: 'Мягкий и гипоаллергенный детский кардиган из тонкой мериносовой шерсти.',
        en: 'Ultra-soft, non-itchy merino wool cardigan designed for everyday comfort.',
      },
      images: [
        'https://images.unsplash.com/photo-1519238263530-99bdd11df2ea?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-11-6y-oat', productId: 'prod-11', size: '6Y', color: 'Oatmeal', colorHex: '#E0D6C6', skuVariant: 'LX-KID-011-6Y-OAT', stock: 7, lowStockThreshold: 3, branchId: mainBranchId },
        { id: 'var-11-8y-nvy', productId: 'prod-11', size: '8Y', color: 'Navy', colorHex: '#1C2841', skuVariant: 'LX-KID-011-8Y-NVY', stock: 5, lowStockThreshold: 3, branchId: mainBranchId },
      ],
      createdAt: now,
    },
    {
      id: 'prod-12',
      sku: 'LX-MEN-012',
      slug: 'structured-linen-blazer',
      categoryId: 'cat-men',
      brand: 'LUXURY ATELIER',
      price: 1350000,
      oldPrice: 1600000,
      costPrice: 680000,
      discountPercent: 16,
      material: '65% Belgian Linen, 35% Silk',
      style: 'Casual',
      isNewCollection: true,
      isTrending: true,
      isBestSeller: true,
      isRecommended: true,
      isActive: true,
      ratingAvg: 4.9,
      reviewsCount: 0,
      salesCount: 36,
      viewsCount: 310,
      name: {
        uz: 'Zig‘ir va Shoyi Pijak',
        ru: 'Льняно-шёлковый пиджак',
        en: 'Structured Linen-Silk Blazer',
      },
      description: {
        uz: 'Belgiya zig‘iri va shoyi aralashmasidan tikilgan yengil va zamonaviy erkaklar pijagi.',
        ru: 'Лёгкий структурированный пиджак из бельгийского льна и натурального шёлка.',
        en: 'Unlined summer-weight blazer woven from Belgian linen and mulberry silk.',
      },
      images: [
        'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=900&q=85',
      ],
      variants: [
        { id: 'var-12-48-snd', productId: 'prod-12', size: '48', color: 'Sand', colorHex: '#C9B99F', skuVariant: 'LX-MEN-012-48-SND', stock: 4, lowStockThreshold: 2, branchId: mainBranchId },
        { id: 'var-12-50-nvy', productId: 'prod-12', size: '50', color: 'Navy', colorHex: '#1C2841', skuVariant: 'LX-MEN-012-50-NVY', stock: 6, lowStockThreshold: 2, branchId: mainBranchId },
      ],
      createdAt: now,
    },
  ];

  const banners: Banner[] = [
    {
      id: 'ban-1',
      title: { uz: 'KUZ / QISH ATELIER', ru: 'ОСЕНЬ / ЗИМА ATELIER', en: 'AUTUMN / WINTER ATELIER' },
      subtitle: { uz: 'Italiya kashmiri va minimalist siluetlar', ru: 'Итальянский кашемир и чистые силуэты', en: 'Italian cashmere & architectural silhouettes' },
      imageUrl: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=85',
      linkUrl: '#new-collection',
      sortOrder: 1,
      isActive: true,
    },
    {
      id: 'ban-2',
      title: { uz: 'AI VIRTUAL TRY-ON', ru: 'ИИ ВИРТУАЛЬНАЯ ПРИМЕРКА', en: 'AI VIRTUAL TRY-ON' },
      subtitle: { uz: 'O‘z rasmingizda kiyib ko‘ring va obraz yarating', ru: 'Примерьте вещи на своём фото за секунды', en: 'Preview any garment on your own photo' },
      imageUrl: 'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&w=1200&q=85',
      linkUrl: '#ai-studio',
      sortOrder: 2,
      isActive: true,
    },
  ];

  const deliveryZones: DeliveryZone[] = [
    { id: 'zone-tashkent-center', name: { uz: 'Toshkent markazi', ru: 'Центр Ташкента', en: 'Tashkent Center' }, fee: 25000, freeDeliveryThreshold: 500000, estimatedMinutes: 90, isActive: true },
    { id: 'zone-tashkent-outer', name: { uz: 'Toshkent tumanlari', ru: 'Районы Ташкента', en: 'Greater Tashkent' }, fee: 35000, freeDeliveryThreshold: 700000, estimatedMinutes: 150, isActive: true },
    { id: 'zone-regions', name: { uz: 'Viloyatlar (BTS/Fargo)', ru: 'Регионы Узбекистана', en: 'Regional Express' }, fee: 55000, freeDeliveryThreshold: 1200000, estimatedMinutes: 1440, isActive: true },
  ];

  const promoCodes: PromoCode[] = [
    {
      id: 'promo-1',
      code: 'LUXURY10',
      discountType: 'percentage',
      discountValue: 10,
      minOrderAmount: 300000,
      usageLimit: 500,
      usedCount: 0,
      perCustomerLimit: 2,
      expiresAt: futureDate,
      isActive: true,
      createdAt: now,
    },
    {
      id: 'promo-2',
      code: 'WELCOME50K',
      discountType: 'fixed',
      discountValue: 50000,
      minOrderAmount: 400000,
      usageLimit: 200,
      usedCount: 0,
      perCustomerLimit: 1,
      expiresAt: futureDate,
      isActive: true,
      createdAt: now,
    },
  ];

  const flashSales: FlashSale[] = [
    {
      id: 'flash-1',
      title: { uz: '48 SOATLIK VIP CHEGIRMA', ru: '48 ЧАСОВ VIP-РАСПРОДАЖИ', en: '48-HOUR PRIVATE FLASH SALE' },
      discountPercent: 20,
      productIds: ['prod-1', 'prod-3', 'prod-5'],
      startsAt: now,
      endsAt: futureDate,
      isActive: true,
    },
  ];

  const giftCards: GiftCard[] = [
    {
      id: 'gc-1',
      code: 'LUX-GIFT-500K',
      initialBalance: 500000,
      currentBalance: 500000,
      expiresAt: new Date(Date.now() + 365 * 24 * 3600 * 1000).toISOString(),
      isActive: true,
      history: [{ id: 'gch-1', amount: 500000, type: 'issue', createdAt: now }],
      createdAt: now,
    },
  ];

  return {
    users: [],
    admins: [
      {
        id: 'admin-super-1',
        telegramId: SUPER_ADMIN_TELEGRAM_ID,
        name: 'Founder Super Admin',
        role: 'SUPER_ADMIN',
        status: 'active',
        isProtected: true,
        createdAt: now,
      },
    ],
    auditLogs: [],
    branches: [
      {
        id: mainBranchId,
        name: 'Tashkent Flagship',
        code: 'TAS-01',
        address: 'Amir Temur Avenue 108, Tashkent',
        phone: '+998 71 200 00 01',
        managerName: 'Main Manager',
        isMain: true,
        isActive: true,
      },
      {
        id: 'branch-sam-01',
        name: 'Samarkand Boutique',
        code: 'SAM-01',
        address: 'Mirzo Ulugbek St 45, Samarkand',
        phone: '+998 66 200 00 02',
        managerName: 'Samarkand Manager',
        isMain: false,
        isActive: true,
      },
    ],
    suppliers: [],
    categories,
    products,
    inventoryTransactions: [],
    carts: {},
    botCheckouts: {},
    wishlists: {},
    recentlyViewed: {},
    comparisons: {},
    restockSubscriptions: [],
    deliveryZones,
    orders: [],
    deliveryAssignments: [],
    promoCodes,
    flashSales,
    loyaltyAccounts: {},
    referrals: [],
    giftCards,
    reviews: [],
    returnRequests: [],
    banners,
    campaigns: [],
    expenses: [],
    virtualTryOns: [],
    settings: {
      storeName: 'LUXURY FASHION',
      currency: 'USD',
      cardNumber: '5614 6835 1394 1807',
      cardHolder: 'Mohirabonu',
      freeDeliveryLimit: 50,
      loyaltyEarnPercent: 3,
      loyaltyExpiryDays: 180,
      referralRewardAmount: 5,
      returnWindowDays: 14,
      returnPolicy: {
        uz: 'Mahsulot 14 kun ichida asl yorlig‘i va qadoqlanishi bilan qaytarilishi yoki almashtirilishi mumkin.',
        ru: 'Товар можно вернуть или обменять в течение 14 дней с сохранением оригинальных бирок.',
        en: 'Items may be returned or exchanged within 14 days with original tags intact.',
      },
      abandonedCartDelayMinutes: 120,
      abandonedCartMaxReminders: 2,
    },
  };
}
