'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Award,
  CheckCircle2,
  Download,
  Gift,
  Grid,
  Heart,
  Home,
  MapPin,
  Minus,
  Moon,
  Package,
  Phone,
  Plus,
  QrCode,
  RotateCcw,
  Scale,
  Search,
  Shield,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Banner,
  Category,
  DeliveryZone,
  FlashSale,
  Language,
  LoyaltyAccount,
  Order,
  PaymentMethod,
  StoreSettings,
  ThemeMode,
} from '@/types';
import { apiFetch, getTelegramWebApp } from '@/lib/client-api';
import { formatDate, formatPrice } from '@/lib/format';
import { getDictionary, tText } from '@/lib/i18n';
import { ProductCard, type EnrichedProduct } from './ProductCard';
import { ProductDetailModal } from './ProductDetailModal';
import { AiStudioView } from './AiStudioView';

type NavTab = 'home' | 'categories' | 'favorites' | 'cart' | 'ai' | 'orders';

interface CartRow {
  id: string;
  productId: string;
  variantId: string;
  quantity: number;
  product: EnrichedProduct;
  variant: EnrichedProduct['variants'][number];
  unitPrice: number;
  lineTotal: number;
}

export function CustomerMiniApp() {
  const [lang, setLang] = useState<Language>('uz');
  const [theme, setTheme] = useState<ThemeMode>('dark');
  const prefsReady = useRef(false);
  const [tab, setTab] = useState<NavTab>('home');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Storefront Data
  const [banners, setBanners] = useState<Banner[]>([]);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [flashSales, setFlashSales] = useState<FlashSale[]>([]);
  const [deliveryZones, setDeliveryZones] = useState<DeliveryZone[]>([]);
  const [settings, setSettings] = useState<StoreSettings | null>(null);
  const [sections, setSections] = useState<{
    newCollection: EnrichedProduct[];
    trending: EnrichedProduct[];
    bestSellers: EnrichedProduct[];
    discounts: EnrichedProduct[];
    recommended: EnrichedProduct[];
  }>({ newCollection: [], trending: [], bestSellers: [], discounts: [], recommended: [] });

  // Catalog / Filter State
  const [catalogProducts, setCatalogProducts] = useState<EnrichedProduct[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [filterBrand, setFilterBrand] = useState('');
  const [filterSize, setFilterSize] = useState('');
  const [filterColor, setFilterColor] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyDiscount, setOnlyDiscount] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'cheapest' | 'expensive' | 'best_selling' | 'popular'>('newest');
  const [showFilters, setShowFilters] = useState(false);

  // User State
  const [wishlist, setWishlist] = useState<EnrichedProduct[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<EnrichedProduct[]>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareItems, setCompareItems] = useState<EnrichedProduct[]>([]);
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [cartItems, setCartItems] = useState<CartRow[]>([]);
  const [cartSubtotal, setCartSubtotal] = useState(0);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loyalty, setLoyalty] = useState<LoyaltyAccount | null>(null);
  const [referralCode, setReferralCode] = useState('');
  const [showLoyaltyModal, setShowLoyaltyModal] = useState(false);
  const [giftCardInput, setGiftCardInput] = useState('');
  const [giftCardResult, setGiftCardResult] = useState<string | null>(null);

  // Modals
  const [activeProduct, setActiveProduct] = useState<EnrichedProduct | null>(null);
  const [aiInitialSubTab, setAiInitialSubTab] = useState<'assistant' | 'outfit' | 'tryon'>('assistant');
  const [aiInitialProduct, setAiInitialProduct] = useState<EnrichedProduct | null>(null);
  const [aiInitialPrompt, setAiInitialPrompt] = useState('');

  // Checkout State
  const [showCheckout, setShowCheckout] = useState(false);
  const [promoInput, setPromoInput] = useState('');
  const [promoDiscount, setPromoDiscount] = useState(0);
  const [appliedPromo, setAppliedPromo] = useState<string | undefined>();
  const [checkoutName, setCheckoutName] = useState('');
  const [checkoutPhone, setCheckoutPhone] = useState('');
  const [checkoutAddress, setCheckoutAddress] = useState('');
  const [checkoutZoneId, setCheckoutZoneId] = useState('');
  const [checkoutNote, setCheckoutNote] = useState('');
  const [checkoutPayment, setCheckoutPayment] = useState<PaymentMethod>('cash');
  const [checkoutLat, setCheckoutLat] = useState<number | undefined>();
  const [checkoutLng, setCheckoutLng] = useState<number | undefined>();
  const [useBonusAmount, setUseBonusAmount] = useState(0);
  const [checkoutGiftCard, setCheckoutGiftCard] = useState('');
  const [receiptImage, setReceiptImage] = useState('');
  const [checkoutSubmitting, setCheckoutSubmitting] = useState(false);
  const [pendingPaymentModal, setPendingPaymentModal] = useState<{
    orderId: string;
    orderNumber: string;
    provider: 'click' | 'payme';
    checkoutUrl?: string;
    error?: string;
    checking?: boolean;
  } | null>(null);

  // Receipt & Return Modals
  const [qrModal, setQrModal] = useState<{ orderNumber: string; qrDataUrl: string; orderId: string } | null>(null);
  const [returnModalOrderId, setReturnModalOrderId] = useState<string | null>(null);
  const [returnType, setReturnType] = useState<'return' | 'exchange'>('return');
  const [returnReason, setReturnReason] = useState('Size mismatch');
  const [returnSize, setReturnSize] = useState('');
  const [returnComment, setReturnComment] = useState('');

  const dict = getDictionary(lang);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  }, []);

  // Apply & persist Theme (only after initial load)
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    if (prefsReady.current) {
      window.localStorage.setItem('luxury_theme', theme);
      apiFetch('/api/auth/telegram', {
        method: 'POST',
        body: JSON.stringify({ theme }),
      }).catch(() => {});
    }
  }, [theme]);

  useEffect(() => {
    if (prefsReady.current) {
      window.localStorage.setItem('luxury_lang', lang);
      apiFetch('/api/auth/telegram', {
        method: 'POST',
        body: JSON.stringify({ language: lang }),
      }).catch(() => {});
    }
  }, [lang]);

  const refreshCatalog = useCallback(async () => {
    const [sfRes, prodRes] = await Promise.all([
      apiFetch<{
        ok: boolean;
        banners: Banner[];
        categories: Category[];
        flashSales: FlashSale[];
        deliveryZones: DeliveryZone[];
        settings: StoreSettings;
        sections: typeof sections;
      }>('/api/storefront'),
      apiFetch<{ ok: boolean; products: EnrichedProduct[] }>('/api/products?limit=48'),
    ]);
    if (sfRes.ok) {
      setBanners(sfRes.banners || []);
      setCategories(sfRes.categories || []);
      setFlashSales(sfRes.flashSales || []);
      setDeliveryZones(sfRes.deliveryZones || []);
      setSettings(sfRes.settings || null);
      setSections(sfRes.sections);
    }
    if (prodRes.ok) setCatalogProducts(prodRes.products || []);
  }, []);

  const refreshUserLists = useCallback(async () => {
    const [cartRes, wishRes, recRes, cmpRes, ordRes, loyRes] = await Promise.all([
      apiFetch<{ ok: boolean; items: CartRow[]; subtotal: number }>('/api/cart'),
      apiFetch<{ ok: boolean; items: EnrichedProduct[] }>('/api/wishlist'),
      apiFetch<{ ok: boolean; items: EnrichedProduct[] }>('/api/recently-viewed'),
      apiFetch<{ ok: boolean; items: EnrichedProduct[] }>('/api/compare'),
      apiFetch<{ ok: boolean; orders: Order[] }>('/api/orders'),
      apiFetch<{ ok: boolean; loyalty: LoyaltyAccount; referralCode: string }>('/api/loyalty'),
    ]);
    if (cartRes.ok) {
      setCartItems(cartRes.items || []);
      setCartSubtotal(cartRes.subtotal || 0);
    }
    if (wishRes.ok) setWishlist(wishRes.items || []);
    if (recRes.ok) setRecentlyViewed(recRes.items || []);
    if (cmpRes.ok) {
      setCompareItems(cmpRes.items || []);
      setCompareIds((cmpRes.items || []).map((i) => i.id));
    }
    if (ordRes.ok) setOrders(ordRes.orders || []);
    if (loyRes.ok) {
      setLoyalty(loyRes.loyalty || null);
      setReferralCode(loyRes.referralCode || '');
    }
  }, []);

  // Initial load
  useEffect(() => {
    const tg = getTelegramWebApp();
    tg?.ready?.();
    tg?.expand?.();

    const savedLang = window.localStorage.getItem('luxury_lang') as Language | null;
    const savedTheme = window.localStorage.getItem('luxury_theme') as ThemeMode | null;
    if (savedLang && ['uz', 'ru'].includes(savedLang)) setLang(savedLang);
    if (savedTheme && ['light', 'dark'].includes(savedTheme)) setTheme(savedTheme);
    prefsReady.current = true;

    if (tg?.initDataUnsafe?.user?.first_name) {
      setCheckoutName(
        `${tg.initDataUnsafe.user.first_name} ${tg.initDataUnsafe.user.last_name || ''}`.trim()
      );
    }

    const params = new URLSearchParams(window.location.search);
    const tabParam = params.get('tab') as NavTab | null;
    if (tabParam && ['home', 'categories', 'favorites', 'cart', 'ai', 'orders'].includes(tabParam)) {
      setTab(tabParam);
    }
    if (params.get('checkout') === '1') {
      setShowCheckout(true);
    }

    Promise.all([
      apiFetch<{
        ok: boolean;
        isAdmin?: boolean;
        user?: {
          phone?: string;
          lastLatitude?: number;
          lastLongitude?: number;
          language?: Language;
          theme?: ThemeMode;
        };
      }>('/api/auth/telegram', { method: 'POST', body: '{}' }),
      apiFetch<{
        ok: boolean;
        banners: Banner[];
        categories: Category[];
        flashSales: FlashSale[];
        deliveryZones: DeliveryZone[];
        settings: StoreSettings;
        sections: typeof sections;
      }>('/api/storefront'),
      apiFetch<{ ok: boolean; products: EnrichedProduct[] }>('/api/products?limit=48'),
    ]).then(([authRes, sfRes, prodRes]) => {
      if (authRes.ok && authRes.isAdmin) {
        setIsAdmin(true);
      } else {
        // Retry once after Telegram WebApp script finishes initializing
        setTimeout(() => {
          if (getTelegramWebApp()?.initData) {
            apiFetch<{ ok: boolean; isAdmin?: boolean }>('/api/auth/telegram', {
              method: 'POST',
              body: '{}',
            }).then((retryRes) => {
              if (retryRes.ok && retryRes.isAdmin) setIsAdmin(true);
            });
          }
        }, 400);
      }
      if (authRes.ok && authRes.user) {
        if (!savedLang && authRes.user.language && ['uz', 'ru'].includes(authRes.user.language)) {
          setLang(authRes.user.language);
        }
        if (!savedTheme && authRes.user.theme) {
          setTheme(authRes.user.theme);
        } else if (!savedTheme && tg?.colorScheme) {
          setTheme(tg.colorScheme);
        }
      }
      if (authRes.ok && authRes.user?.phone) {
        setCheckoutPhone(authRes.user.phone);
      }
      if (authRes.ok && typeof authRes.user?.lastLatitude === 'number' && typeof authRes.user?.lastLongitude === 'number') {
        setCheckoutLat(authRes.user.lastLatitude);
        setCheckoutLng(authRes.user.lastLongitude);
        setCheckoutAddress((prev) =>
          prev || `GPS: ${authRes.user!.lastLatitude!.toFixed(5)}, ${authRes.user!.lastLongitude!.toFixed(5)}`
        );
      }
      if (sfRes.ok) {
        setBanners(sfRes.banners || []);
        setCategories(sfRes.categories || []);
        setFlashSales(sfRes.flashSales || []);
        setDeliveryZones(sfRes.deliveryZones || []);
        if (sfRes.deliveryZones?.[0]) setCheckoutZoneId(sfRes.deliveryZones[0].id);
        setSettings(sfRes.settings || null);
        setSections(sfRes.sections);
      }
      if (prodRes.ok) setCatalogProducts(prodRes.products || []);
      setLoading(false);
    });

    refreshUserLists();
  }, [refreshUserLists]);

  // Banner auto-slider
  useEffect(() => {
    if (banners.length <= 1) return;
    const t = setInterval(() => setBannerIdx((i) => (i + 1) % banners.length), 5000);
    return () => clearInterval(t);
  }, [banners.length]);

  // Real-time search & filter query
  useEffect(() => {
    const sp = new URLSearchParams();
    if (searchQuery) sp.set('q', searchQuery);
    if (selectedCategory && selectedCategory !== 'all') sp.set('categoryId', selectedCategory);
    if (filterBrand) sp.set('brand', filterBrand);
    if (filterSize) sp.set('size', filterSize);
    if (filterColor) sp.set('color', filterColor);
    if (minPrice) sp.set('minPrice', minPrice);
    if (maxPrice) sp.set('maxPrice', maxPrice);
    if (onlyDiscount) sp.set('onlyDiscount', 'true');
    if (inStockOnly) sp.set('inStockOnly', 'true');
    sp.set('sort', sortBy);
    apiFetch<{ ok: boolean; products: EnrichedProduct[] }>(`/api/products?${sp.toString()}`).then(
      (res) => {
        if (res.ok) setCatalogProducts(res.products || []);
      }
    );
  }, [searchQuery, selectedCategory, filterBrand, filterSize, filterColor, minPrice, maxPrice, onlyDiscount, inStockOnly, sortBy]);

  const wishlistIds = useMemo(() => new Set(wishlist.map((w) => w.id)), [wishlist]);
  const cartCount = useMemo(() => cartItems.reduce((s, i) => s + i.quantity, 0), [cartItems]);

  const handleToggleWishlist = async (productId: string) => {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred('light');
    await apiFetch('/api/wishlist', { method: 'POST', body: JSON.stringify({ productId }) });
    await refreshUserLists();
  };

  const handleToggleCompare = async (productId: string) => {
    await apiFetch('/api/compare', { method: 'POST', body: JSON.stringify({ productId }) });
    await refreshUserLists();
    notify('⚖️ Compare list updated (max 3)');
  };

  const handleAddToCart = async (productId: string, variantId: string) => {
    getTelegramWebApp()?.HapticFeedback?.impactOccurred('medium');
    await apiFetch('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ action: 'add', productId, variantId, quantity: 1 }),
    });
    await refreshUserLists();
    notify(dict.product.addedToCart);
  };

  const handleCartQty = async (variantId: string, quantity: number) => {
    await apiFetch('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ action: 'update', variantId, quantity }),
    });
    await refreshUserLists();
  };

  const handleCartSwitchVariant = async (variantId: string, newVariantId: string) => {
    if (variantId === newVariantId) return;
    await apiFetch('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ action: 'switch_variant', variantId, newVariantId }),
    });
    await refreshUserLists();
    notify('✅ Variant updated');
  };

  const handleApplyPromo = async () => {
    const res = await apiFetch<{ ok: boolean; discountAmount: number; error?: string }>(
      '/api/cart/promo',
      { method: 'POST', body: JSON.stringify({ code: promoInput, subtotal: cartSubtotal }) }
    );
    if (res.ok) {
      setPromoDiscount(res.discountAmount);
      setAppliedPromo(promoInput.trim().toUpperCase());
      notify(`✅ -${formatPrice(res.discountAmount)}`);
    } else {
      notify(res.error || 'Invalid promo code');
    }
  };

  const selectedZone = deliveryZones.find((z) => z.id === checkoutZoneId) || deliveryZones[0];
  const deliveryFee =
    cartSubtotal >= (selectedZone?.freeDeliveryThreshold ?? settings?.freeDeliveryLimit ?? 500000)
      ? 0
      : (selectedZone?.fee ?? 25000);
  const finalTotal = Math.max(0, cartSubtotal - promoDiscount - useBonusAmount + deliveryFee);

  const handleCaptureLocation = () => {
    if (!navigator.geolocation) {
      notify('Geolocation not supported');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCheckoutLat(pos.coords.latitude);
        setCheckoutLng(pos.coords.longitude);
        if (!checkoutAddress) {
          setCheckoutAddress(`GPS: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
        }
        notify(dict.checkout.locationCaptured);
      },
      () => notify('GPS permission denied')
    );
  };

  const handleShareTelegramContact = () => {
    const tg = getTelegramWebApp();
    if (tg?.requestContact) {
      tg.requestContact((ok) => {
        if (ok) {
          notify('📱 Contact shared');
          const syncPhone = () =>
            apiFetch<{ ok: boolean; user?: { phone?: string } }>('/api/auth/telegram', {
              method: 'POST',
              body: '{}',
            }).then((res) => {
              if (res.ok && res.user?.phone) {
                setCheckoutPhone(res.user.phone);
              }
            });
          setTimeout(syncPhone, 1200);
          setTimeout(syncPhone, 2800);
        }
      });
    } else {
      notify('Available inside Telegram Mini App');
    }
  };

  const handleCheckoutSubmit = async () => {
    if (checkoutPayment === 'card' && !receiptImage) {
      notify('🧾 Iltimos, karta orqali to‘lov chekini yuklang.');
      return;
    }
    setCheckoutSubmitting(true);
    try {
      const res = await apiFetch<{ ok: boolean; order?: Order; error?: string }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          customerName: checkoutName || 'Telegram User',
          customerPhone: checkoutPhone || undefined,
          address: checkoutAddress || undefined,
          latitude: checkoutLat,
          longitude: checkoutLng,
          note: checkoutNote,
          paymentMethod: checkoutPayment,
          receiptImageUrl: checkoutPayment === 'card' ? receiptImage : undefined,
          deliveryZoneId: checkoutZoneId,
          promoCode: appliedPromo,
          useBonusAmount,
        }),
      });
      if (res.ok && res.order) {
        const createdOrder = res.order;
        setShowCheckout(false);
        setPromoDiscount(0);
        setAppliedPromo(undefined);
        setReceiptImage('');
        await Promise.all([refreshUserLists(), refreshCatalog()]);

        if (checkoutPayment === 'click' || checkoutPayment === 'payme') {
          const payUrl =
            checkoutPayment === 'click' ? '/api/payments/click' : '/api/payments/payme';
          const payBody =
            checkoutPayment === 'click'
              ? { orderId: createdOrder.id }
              : { action: 'create_link', orderId: createdOrder.id };
          const payRes = await apiFetch<{
            ok: boolean;
            configured?: boolean;
            checkoutUrl?: string;
            error?: string;
          }>(payUrl, { method: 'POST', body: JSON.stringify(payBody) });

          if (payRes.ok && payRes.checkoutUrl) {
            const tg = getTelegramWebApp();
            if (tg?.openLink) tg.openLink(payRes.checkoutUrl);
            else window.open(payRes.checkoutUrl, '_blank');
          }
          setPendingPaymentModal({
            orderId: createdOrder.id,
            orderNumber: createdOrder.orderNumber,
            provider: checkoutPayment,
            checkoutUrl: payRes.checkoutUrl,
            error: payRes.error,
          });
        } else {
          setTab('orders');
          notify(dict.checkout.orderSuccess);
        }
      } else {
        notify(res.error || 'Checkout error');
      }
    } finally {
      setCheckoutSubmitting(false);
    }
  };

  const openReceiptQr = async (orderId: string) => {
    const res = await apiFetch<{
      ok: boolean;
      receipt?: { orderNumber: string; qrDataUrl: string };
    }>(`/api/orders/${orderId}/receipt`);
    if (res.ok && res.receipt) {
      setQrModal({
        orderId,
        orderNumber: res.receipt.orderNumber,
        qrDataUrl: res.receipt.qrDataUrl,
      });
    }
  };

  const submitReturnRequest = async () => {
    if (!returnModalOrderId) return;
    const res = await apiFetch<{ ok: boolean }>('/api/returns', {
      method: 'POST',
      body: JSON.stringify({
        orderId: returnModalOrderId,
        type: returnType,
        requestedSize: returnSize || undefined,
        reason: returnReason,
        comment: returnComment,
      }),
    });
    if (res.ok) {
      setReturnModalOrderId(null);
      await refreshUserLists();
      notify('✅ Request submitted');
    }
  };

  const activeFlash = flashSales[0];
  const flashCountdown = activeFlash
    ? Math.max(0, Math.floor((new Date(activeFlash.endsAt).getTime() - Date.now()) / 3600000))
    : 0;

  return (
    <div className="mx-auto min-h-screen max-w-2xl pb-24">
      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed left-1/2 top-4 z-[70] -translate-x-1/2 rounded-full bg-[#b89550] px-4 py-2 text-xs font-semibold text-black shadow-xl"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-color)] bg-[var(--bg-primary)]/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setTab('home')}
            className="font-editorial text-xl font-bold tracking-[0.14em]"
          >
            LUXURY
          </button>

          <div className="flex items-center gap-1.5">
            {compareIds.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCompareModal(true)}
                className="flex items-center gap-1 rounded-full border border-[#b89550] px-2.5 py-1 text-[11px] font-medium text-[#b89550]"
              >
                <Scale className="h-3.5 w-3.5" />
                {compareIds.length}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowLoyaltyModal(true)}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-color)]"
              title={dict.loyalty.title}
            >
              <Award className="h-4 w-4 text-[#b89550]" />
            </button>

            <button
              type="button"
              onClick={() => setTab('orders')}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-color)]"
              title={dict.nav.orders}
            >
              <Package className="h-4 w-4" />
            </button>

            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as Language)}
              className="h-8 rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-2 text-[11px] font-semibold uppercase"
            >
              <option value="uz">UZ</option>
              <option value="ru">RU</option>
            </select>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[var(--border-color)]"
              aria-label="Theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-[#b89550]" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Real-time Search */}
        <div className="mt-2.5 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (tab !== 'categories' && e.target.value.trim()) setTab('categories');
              }}
              placeholder={dict.home.searchPlaceholder}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] py-2 pl-9 pr-3 text-xs outline-none focus:border-[#b89550]"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setTab('categories');
              setShowFilters((s) => !s);
            }}
            className="flex items-center justify-center rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] px-3"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="px-4 pt-4">
        {loading ? (
          <div className="grid grid-cols-2 gap-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="aspect-[3/4] animate-pulse rounded-2xl bg-[var(--bg-secondary)]" />
            ))}
          </div>
        ) : (
          <>
            {/* TAB: HOME */}
            {tab === 'home' && (
              <div className="space-y-6">
                {/* Banner Slider */}
                {banners[bannerIdx] && (
                  <div
                    onClick={() => {
                      if (banners[bannerIdx].linkUrl === '#ai-studio') setTab('ai');
                      else setTab('categories');
                    }}
                    className="relative aspect-[16/10] cursor-pointer overflow-hidden rounded-3xl border border-[var(--border-color)]"
                  >
                    <img
                      src={banners[bannerIdx].imageUrl}
                      alt={tText(banners[bannerIdx].title, lang)}
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent p-5 flex flex-col justify-end text-white">
                      <span className="text-[10px] uppercase tracking-[0.22em] text-[#d4af63]">
                        LUXURY ATELIER 2026
                      </span>
                      <h1 className="font-editorial mt-1 text-2xl font-bold">
                        {tText(banners[bannerIdx].title, lang)}
                      </h1>
                      <p className="mt-0.5 text-xs text-white/80">
                        {tText(banners[bannerIdx].subtitle, lang)}
                      </p>
                    </div>
                  </div>
                )}

                {/* Flash Sale Banner */}
                {activeFlash && (
                  <div className="flex items-center justify-between rounded-2xl border border-[#b89550]/40 bg-[#b89550]/10 px-4 py-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-widest text-[#b89550]">
                        ⚡ {tText(activeFlash.title, lang)} (-{activeFlash.discountPercent}%)
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {flashCountdown}h left
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setOnlyDiscount(true);
                        setTab('categories');
                      }}
                      className="rounded-full bg-[#b89550] px-3.5 py-1.5 text-xs font-semibold text-black"
                    >
                      {dict.home.viewAll}
                    </button>
                  </div>
                )}

                {/* Categories Strip */}
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.id);
                        setTab('categories');
                      }}
                      className="shrink-0 rounded-full border border-[var(--border-color)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs font-medium transition hover:border-[#b89550]"
                    >
                      {tText(cat.name, lang)}
                    </button>
                  ))}
                </div>

                {/* AI Studio Callout */}
                <div
                  onClick={() => setTab('ai')}
                  className="flex cursor-pointer items-center justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-4"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#b89550]/20 text-[#b89550]">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold">{dict.home.aiStudioBanner}</h3>
                      <p className="text-xs text-[var(--text-muted)]">{dict.home.aiStudioDesc}</p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[var(--accent)] px-3 py-1.5 text-[11px] font-semibold text-[var(--bg-primary)]">
                    {dict.home.openAi}
                  </span>
                </div>

                {/* Editorial Sections */}
                {(
                  [
                    [dict.home.newCollection, sections.newCollection],
                    [dict.home.trending, sections.trending],
                    [dict.home.bestSellers, sections.bestSellers],
                    [dict.home.discounts, sections.discounts],
                    [dict.home.recommended, sections.recommended],
                  ] as Array<[string, EnrichedProduct[]]>
                ).map(
                  ([title, list]) =>
                    list.length > 0 && (
                      <section key={title} className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h2 className="font-editorial text-xl font-semibold">{title}</h2>
                          <button
                            type="button"
                            onClick={() => setTab('categories')}
                            className="text-xs text-[#b89550]"
                          >
                            {dict.home.viewAll} →
                          </button>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          {list.slice(0, 4).map((p) => (
                            <ProductCard
                              key={p.id}
                              product={p}
                              lang={lang}
                              isWishlisted={wishlistIds.has(p.id)}
                              isCompared={compareIds.includes(p.id)}
                              onOpen={setActiveProduct}
                              onToggleWishlist={handleToggleWishlist}
                              onToggleCompare={handleToggleCompare}
                            />
                          ))}
                        </div>
                      </section>
                    )
                )}

                {/* Recently Viewed */}
                {recentlyViewed.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="font-editorial text-lg font-semibold">
                        {dict.home.recentlyViewed}
                      </h2>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch('/api/recently-viewed', { method: 'DELETE' });
                          setRecentlyViewed([]);
                        }}
                        className="text-xs text-[var(--text-muted)]"
                      >
                        {dict.home.clearHistory}
                      </button>
                    </div>
                    <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                      {recentlyViewed.map((p) => (
                        <div
                          key={p.id}
                          onClick={() => setActiveProduct(p)}
                          className="w-28 shrink-0 cursor-pointer"
                        >
                          <img
                            src={p.images[0]}
                            alt={tText(p.name, lang)}
                            className="aspect-[3/4] w-full rounded-xl object-cover"
                          />
                          <p className="mt-1 truncate text-xs">{tText(p.name, lang)}</p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* TAB: CATEGORIES & FILTERED CATALOG */}
            {tab === 'categories' && (
              <div className="space-y-4">
                <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('all')}
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium ${
                      selectedCategory === 'all'
                        ? 'bg-[var(--accent)] text-[var(--bg-primary)]'
                        : 'border border-[var(--border-color)]'
                    }`}
                  >
                    {dict.filters.all}
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setSelectedCategory(cat.id)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium ${
                        selectedCategory === cat.id
                          ? 'bg-[var(--accent)] text-[var(--bg-primary)]'
                          : 'border border-[var(--border-color)]'
                      }`}
                    >
                      {tText(cat.name, lang)}
                    </button>
                  ))}
                </div>

                {/* Advanced Filter & Sort Panel */}
                {showFilters && (
                  <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3 text-xs">
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-2"
                    >
                      <option value="newest">{dict.filters.sortNewest}</option>
                      <option value="cheapest">{dict.filters.sortCheapest}</option>
                      <option value="expensive">{dict.filters.sortExpensive}</option>
                      <option value="best_selling">{dict.filters.sortBestSelling}</option>
                      <option value="popular">{dict.filters.sortPopular}</option>
                    </select>
                    <input
                      value={filterBrand}
                      onChange={(e) => setFilterBrand(e.target.value)}
                      placeholder={dict.filters.brand}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-2"
                    />
                    <input
                      value={filterSize}
                      onChange={(e) => setFilterSize(e.target.value)}
                      placeholder={dict.filters.size}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-2"
                    />
                    <input
                      value={filterColor}
                      onChange={(e) => setFilterColor(e.target.value)}
                      placeholder={dict.filters.color}
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-2"
                    />
                    <input
                      type="number"
                      value={minPrice}
                      onChange={(e) => setMinPrice(e.target.value)}
                      placeholder="Min $"
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-2"
                    />
                    <input
                      type="number"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      placeholder="Max $"
                      className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-2"
                    />
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={onlyDiscount}
                        onChange={(e) => setOnlyDiscount(e.target.checked)}
                      />
                      {dict.filters.onlyDiscount}
                    </label>
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={inStockOnly}
                        onChange={(e) => setInStockOnly(e.target.checked)}
                      />
                      {dict.filters.inStockOnly}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterBrand('');
                        setFilterSize('');
                        setFilterColor('');
                        setMinPrice('');
                        setMaxPrice('');
                        setOnlyDiscount(false);
                        setInStockOnly(false);
                        setSortBy('newest');
                        setSelectedCategory('all');
                      }}
                      className="col-span-2 rounded-xl border border-[var(--border-color)] py-1.5 text-center text-xs font-medium text-[#b89550]"
                    >
                      {dict.filters.reset}
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  {catalogProducts.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={p}
                      lang={lang}
                      isWishlisted={wishlistIds.has(p.id)}
                      isCompared={compareIds.includes(p.id)}
                      onOpen={setActiveProduct}
                      onToggleWishlist={handleToggleWishlist}
                      onToggleCompare={handleToggleCompare}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* TAB: FAVORITES */}
            {tab === 'favorites' && (
              <div className="space-y-4">
                <h2 className="font-editorial text-2xl font-semibold">
                  {dict.nav.favorites} ({wishlist.length})
                </h2>
                {wishlist.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[var(--text-muted)]">
                    No saved items yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {wishlist.map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        lang={lang}
                        isWishlisted
                        isCompared={compareIds.includes(p.id)}
                        onOpen={setActiveProduct}
                        onToggleWishlist={handleToggleWishlist}
                        onToggleCompare={handleToggleCompare}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: CART */}
            {tab === 'cart' && (
              <div className="space-y-4">
                <h2 className="font-editorial text-2xl font-semibold">{dict.cart.title}</h2>
                {cartItems.length === 0 ? (
                  <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-8 text-center">
                    <ShoppingBag className="mx-auto h-10 w-10 text-[var(--text-muted)]" />
                    <p className="mt-3 text-sm font-medium">{dict.cart.empty}</p>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">{dict.cart.emptyDesc}</p>
                  </div>
                ) : (
                  <>
                    <div className="space-y-3">
                      {cartItems.map((ci) => (
                        <div
                          key={ci.id}
                          className="flex gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3"
                        >
                          <img
                            src={ci.product.images[0]}
                            alt={tText(ci.product.name, lang)}
                            className="h-24 w-20 rounded-xl object-cover"
                          />
                          <div className="flex flex-1 flex-col justify-between">
                            <div>
                              <h3 className="text-sm font-medium">{tText(ci.product.name, lang)}</h3>
                              <select
                                value={ci.variantId}
                                onChange={(e) => handleCartSwitchVariant(ci.variantId, e.target.value)}
                                className="mt-1 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] px-2 py-0.5 text-[11px] text-[var(--text-muted)]"
                              >
                                {ci.product.variants.map((v) => (
                                  <option key={v.id} value={v.id} disabled={v.stock === 0 && v.id !== ci.variantId}>
                                    {v.size} • {v.color} ({v.stock})
                                  </option>
                                ))}
                              </select>
                              <p className="mt-1 text-xs font-semibold text-[#b89550]">
                                {formatPrice(ci.lineTotal)}
                              </p>
                            </div>
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2 rounded-lg border border-[var(--border-color)] px-2 py-1">
                                <button
                                  type="button"
                                  onClick={() => handleCartQty(ci.variantId, ci.quantity - 1)}
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="text-xs font-semibold">{ci.quantity}</span>
                                <button
                                  type="button"
                                  onClick={() => handleCartQty(ci.variantId, ci.quantity + 1)}
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => handleCartQty(ci.variantId, 0)}
                                className="text-red-500"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Promo Code */}
                    <div className="flex gap-2">
                      <input
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder={dict.cart.promoPlaceholder}
                        className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2.5 text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        className="rounded-xl border border-[#b89550] px-4 py-2.5 text-xs font-semibold text-[#b89550]"
                      >
                        {dict.cart.applyPromo}
                      </button>
                    </div>

                    {/* Summary */}
                    <div className="space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 text-xs">
                      <div className="flex justify-between">
                        <span className="text-[var(--text-muted)]">{dict.cart.subtotal}</span>
                        <span>{formatPrice(cartSubtotal)}</span>
                      </div>
                      {promoDiscount > 0 && (
                        <div className="flex justify-between text-emerald-500">
                          <span>{dict.cart.discount}</span>
                          <span>-{formatPrice(promoDiscount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-[var(--text-muted)]">{dict.cart.deliveryFee}</span>
                        <span>{deliveryFee === 0 ? dict.cart.freeDelivery : formatPrice(deliveryFee)}</span>
                      </div>
                      <div className="flex justify-between border-t border-[var(--border-color)] pt-2 text-sm font-bold">
                        <span>{dict.cart.total}</span>
                        <span>{formatPrice(finalTotal)}</span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowCheckout(true)}
                      className="w-full rounded-2xl bg-[#b89550] py-3.5 text-sm font-semibold text-black"
                    >
                      {dict.cart.checkout}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* TAB: AI STUDIO */}
            {tab === 'ai' && (
              <AiStudioView
                lang={lang}
                products={catalogProducts}
                initialSubTab={aiInitialSubTab}
                initialProduct={aiInitialProduct}
                initialPrompt={aiInitialPrompt}
                onOpenProduct={setActiveProduct}
                onAddToCart={handleAddToCart}
                onNotify={notify}
              />
            )}

            {/* TAB: MY ORDERS */}
            {tab === 'orders' && (
              <div className="space-y-4">
                <h2 className="font-editorial text-2xl font-semibold">{dict.orders.title}</h2>
                {orders.length === 0 ? (
                  <p className="py-12 text-center text-sm text-[var(--text-muted)]">{dict.orders.empty}</p>
                ) : (
                  orders.map((o) => (
                    <div
                      key={o.id}
                      className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold">#{o.orderNumber}</p>
                          <p className="text-[11px] text-[var(--text-muted)]">{formatDate(o.createdAt, lang)}</p>
                        </div>
                        <span className="rounded-full bg-[#b89550]/15 px-3 py-1 text-xs font-semibold text-[#b89550]">
                          {dict.orders.statuses[o.status]}
                        </span>
                      </div>
                      {/* Live Order Progress Stepper */}
                      {o.status !== 'cancelled' && o.status !== 'return_requested' && (
                        <div className="grid grid-cols-5 gap-1 pt-1">
                          {(['new', 'confirmed', 'processing', 'shipping', 'delivered'] as const).map((step, idx) => {
                            const orderSteps = ['new', 'confirmed', 'processing', 'ready', 'shipping', 'delivered'];
                            const curIdx = orderSteps.indexOf(o.status);
                            const stepIdx = orderSteps.indexOf(step);
                            const active = curIdx >= stepIdx;
                            return (
                              <div key={step} className="space-y-1">
                                <div className={`h-1.5 rounded-full ${active ? 'bg-[#b89550]' : 'bg-[var(--bg-secondary)]'}`} />
                                <p className={`text-center text-[9px] ${active ? 'text-[#b89550]' : 'text-[var(--text-muted)]'}`}>
                                  {idx + 1}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                      <p className="text-xs text-[var(--text-muted)]">{o.address}</p>
                      <p className="text-sm font-semibold">{formatPrice(o.totalAmount)}</p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => openReceiptQr(o.id)}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-color)] py-2 text-xs font-medium"
                        >
                          <QrCode className="h-3.5 w-3.5" />
                          {dict.orders.qrReceipt}
                        </button>
                        <button
                          type="button"
                          onClick={() => setReturnModalOrderId(o.id)}
                          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--border-color)] py-2 text-xs font-medium"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {dict.orders.requestReturn}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Bottom Navigation (5 items, + Admin tab exclusively for verified admins) */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 border-t border-[var(--border-color)] bg-[var(--bg-primary)]/95 backdrop-blur-md">
        <div className={`mx-auto grid max-w-2xl py-2 ${isAdmin ? 'grid-cols-6' : 'grid-cols-5'}`}>
          {(
            [
              ['home', Home, dict.nav.home],
              ['categories', Grid, dict.nav.categories],
              ['favorites', Heart, `${dict.nav.favorites}${wishlist.length ? ` (${wishlist.length})` : ''}`],
              ['cart', ShoppingBag, `${dict.nav.cart}${cartCount ? ` (${cartCount})` : ''}`],
              ['ai', Sparkles, dict.nav.ai],
            ] as Array<[NavTab, typeof Home, string]>
          ).map(([id, Icon, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex flex-col items-center gap-0.5 text-[10px] font-medium transition ${
                tab === id ? 'text-[#b89550]' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="truncate max-w-[68px]">{label}</span>
            </button>
          ))}
          {isAdmin && (
            <a
              href="/admin"
              className="flex flex-col items-center gap-0.5 text-[10px] font-medium text-[#b89550] transition hover:opacity-80"
            >
              <Shield className="h-5 w-5" />
              <span className="truncate max-w-[68px]">Admin</span>
            </a>
          )}
        </div>
      </nav>

      {/* Product Details Modal */}
      {activeProduct && (
        <ProductDetailModal
          product={activeProduct}
          lang={lang}
          isWishlisted={wishlistIds.has(activeProduct.id)}
          getVariantQty={(variantId) =>
            cartItems.find((ci) => ci.variantId === variantId)?.quantity || 0
          }
          onClose={() => setActiveProduct(null)}
          onAddToCart={handleAddToCart}
          onUpdateCartQty={handleCartQty}
          onToggleWishlist={handleToggleWishlist}
          onAskAi={(p) => {
            setActiveProduct(null);
            setAiInitialSubTab('assistant');
            setAiInitialPrompt(`${tText(p.name, lang)} haqida ma'lumot ber`);
            setTab('ai');
          }}
          onTryOn={(p) => {
            setActiveProduct(null);
            setAiInitialSubTab('tryon');
            setAiInitialProduct(p);
            setTab('ai');
          }}
          onSelectProduct={setActiveProduct}
          onNotify={notify}
        />
      )}

      {/* Checkout Modal */}
      {showCheckout && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-t-3xl border border-[var(--border-color)] bg-[var(--bg-primary)] p-5 sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="font-editorial text-xl font-semibold">{dict.checkout.title}</h2>
              <button type="button" onClick={() => setShowCheckout(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>

            {getTelegramWebApp()?.initData && (
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch<{ ok: boolean; error?: string }>(
                    '/api/checkout/start-bot',
                    {
                      method: 'POST',
                      body: JSON.stringify({ promoCode: appliedPromo }),
                    }
                  );
                  if (res.ok) {
                    getTelegramWebApp()?.close?.();
                  } else {
                    notify(res.error || 'Bot orqali yuborishda xatolik');
                  }
                }}
                className="w-full rounded-xl border border-[#b89550] bg-[#b89550]/10 py-2.5 text-xs font-semibold text-[#b89550]"
              >
                📱📍 Bot orqali telefon va lokatsiya yuborish
              </button>
            )}

            {loyalty && loyalty.balance > 0 && (
              <label className="flex items-center justify-between rounded-xl border border-[var(--border-color)] px-3 py-2 text-xs">
                <span>{dict.checkout.useBonus} ({formatPrice(loyalty.balance)})</span>
                <input
                  type="checkbox"
                  checked={useBonusAmount > 0}
                  onChange={(e) => setUseBonusAmount(e.target.checked ? loyalty.balance : 0)}
                />
              </label>
            )}

            <div className="flex gap-2">
              <input
                value={promoInput}
                onChange={(e) => setPromoInput(e.target.value)}
                placeholder={dict.cart.promoPlaceholder}
                className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={handleApplyPromo}
                className="rounded-xl border border-[#b89550] px-3.5 py-2 text-xs font-semibold text-[#b89550]"
              >
                {dict.cart.applyPromo}
              </button>
            </div>
            {promoDiscount > 0 && (
              <p className="text-xs font-medium text-emerald-500">
                ✅ {appliedPromo}: -{formatPrice(promoDiscount)}
              </p>
            )}

            <div className="grid grid-cols-2 gap-2">
              {(['cash', 'card'] as const).map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setCheckoutPayment(pm)}
                  className={`rounded-xl border py-2.5 text-xs font-medium ${
                    checkoutPayment === pm
                      ? 'border-[#b89550] bg-[#b89550]/15 text-[#b89550]'
                      : 'border-[var(--border-color)]'
                  }`}
                >
                  {dict.checkout[pm]}
                </button>
              ))}
            </div>

            {checkoutPayment === 'card' && (
              <div className="space-y-2.5 rounded-2xl border border-[#b89550]/40 bg-[#b89550]/10 p-3.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Karta raqami:</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(settings?.cardNumber || '5614 6835 1394 1807');
                      notify('✅ Karta raqami nusxalandi');
                    }}
                    className="font-mono font-bold text-[#b89550]"
                  >
                    {settings?.cardNumber || '5614 6835 1394 1807'} 📋
                  </button>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">Karta egasi:</span>
                  <span className="font-semibold">{settings?.cardHolder || 'Mohirabonu'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[var(--text-muted)]">To‘lov summasi:</span>
                  <span className="font-bold text-[#b89550]">{formatPrice(finalTotal)}</span>
                </div>
                <label className="block cursor-pointer rounded-xl border border-dashed border-[#b89550] bg-[var(--bg-card)] p-2.5 text-center">
                  <span className="font-medium">
                    {receiptImage ? '✅ Chek yuklandi (almashtirish)' : '🧾 To‘lov chekini (rasm) yuklang'}
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => setReceiptImage(String(reader.result || ''));
                      reader.readAsDataURL(file);
                    }}
                    className="hidden"
                  />
                </label>
                {receiptImage && (
                  <img src={receiptImage} alt="Chek" className="mx-auto h-24 rounded-lg object-contain" />
                )}
              </div>
            )}

            <textarea
              value={checkoutNote}
              onChange={(e) => setCheckoutNote(e.target.value)}
              placeholder={dict.checkout.note}
              rows={2}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-xs"
            />

            <button
              type="button"
              disabled={checkoutSubmitting}
              onClick={handleCheckoutSubmit}
              className="w-full rounded-2xl bg-[#b89550] py-3.5 text-sm font-semibold text-black"
            >
              {checkoutSubmitting ? '...' : `${dict.checkout.confirmOrder} (${formatPrice(finalTotal)})`}
            </button>
          </div>
        </div>
      )}

      {/* Click / Payme Payment Verification Modal */}
      {pendingPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 text-center">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase">
                {pendingPaymentModal.provider} — #{pendingPaymentModal.orderNumber}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setPendingPaymentModal(null);
                  setTab('orders');
                }}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            {pendingPaymentModal.checkoutUrl ? (
              <>
                <p className="text-xs text-[var(--text-muted)]">
                  To‘lovni {pendingPaymentModal.provider.toUpperCase()} ilovasida yakunlang, so‘ng pastdagi tugmani bosing.
                </p>
                <a
                  href={pendingPaymentModal.checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block w-full rounded-xl border border-[#b89550] py-2.5 text-xs font-semibold text-[#b89550]"
                >
                  {pendingPaymentModal.provider.toUpperCase()} ilovasini ochish
                </a>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch<{ ok: boolean; order?: Order }>(
                      `/api/orders/${pendingPaymentModal.orderId}`
                    );
                    if (res.ok && res.order?.paymentStatus === 'paid') {
                      setPendingPaymentModal(null);
                      await refreshUserLists();
                      setTab('orders');
                      notify('✅ To‘lov tasdiqlandi! Buyurtma qabul qilindi.');
                    } else {
                      notify('⏳ To‘lov hali tasdiqlanmadi. Birozdan so‘ng qayta tekshiring.');
                    }
                  }}
                  className="w-full rounded-xl bg-[#b89550] py-2.5 text-xs font-semibold text-black"
                >
                  To‘lov holatini tekshirish
                </button>
              </>
            ) : (
              <>
                <p className="text-xs text-amber-500">
                  {pendingPaymentModal.error || 'Click/Payme API kalitlari .env da sozlanmagan.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPendingPaymentModal(null);
                    setTab('orders');
                  }}
                  className="w-full rounded-xl bg-[#b89550] py-2.5 text-xs font-semibold text-black"
                >
                  Buyurtmalarimga o‘tish
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* QR Receipt Modal */}
      {qrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5 text-center">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold">#{qrModal.orderNumber}</h3>
              <button type="button" onClick={() => setQrModal(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <img src={qrModal.qrDataUrl} alt="QR Receipt" className="mx-auto h-48 w-48 rounded-xl bg-white p-2" />
            <a
              href={`/api/orders/${qrModal.orderId}/receipt?format=pdf`}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#b89550] py-2.5 text-xs font-semibold text-black"
            >
              <Download className="h-4 w-4" />
              {dict.checkout.downloadReceipt}
            </a>
          </div>
        </div>
      )}

      {/* Return / Exchange Modal */}
      {returnModalOrderId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{dict.orders.requestReturn}</h3>
              <button type="button" onClick={() => setReturnModalOrderId(null)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['return', 'exchange'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setReturnType(t)}
                  className={`rounded-xl border py-2 text-xs uppercase ${
                    returnType === t ? 'border-[#b89550] bg-[#b89550]/15' : 'border-[var(--border-color)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <input
              value={returnReason}
              onChange={(e) => setReturnReason(e.target.value)}
              placeholder="Reason"
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
            />
            {returnType === 'exchange' && (
              <input
                value={returnSize}
                onChange={(e) => setReturnSize(e.target.value)}
                placeholder="Requested size / color"
                className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
              />
            )}
            <textarea
              value={returnComment}
              onChange={(e) => setReturnComment(e.target.value)}
              placeholder="Comment"
              rows={2}
              className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={submitReturnRequest}
              className="w-full rounded-xl bg-[#b89550] py-2.5 text-xs font-semibold text-black"
            >
              Submit
            </button>
          </div>
        </div>
      )}

      {/* Product Comparison Modal */}
      {showCompareModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="max-h-[85vh] w-full max-w-2xl overflow-auto rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="font-editorial text-lg font-semibold">{dict.home.compare}</h3>
              <button type="button" onClick={() => setShowCompareModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              {compareItems.map((item) => (
                <div key={item.id} className="space-y-2 rounded-xl border border-[var(--border-color)] p-2.5">
                  <img src={item.images[0]} alt="" className="aspect-[3/4] w-full rounded-lg object-cover" />
                  <p className="font-semibold">{tText(item.name, lang)}</p>
                  <p className="text-[#b89550]">{formatPrice(item.effective?.price ?? item.price)}</p>
                  <p>Brand: {item.brand}</p>
                  <p>Material: {item.material}</p>
                  <p>Rating: {item.ratingAvg} ★</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Loyalty, Referral & Gift Card Modal */}
      {showLoyaltyModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm space-y-4 rounded-3xl border border-[var(--border-color)] bg-[var(--bg-card)] p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-editorial text-lg font-semibold">{dict.loyalty.title}</h3>
              <button type="button" onClick={() => setShowLoyaltyModal(false)}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="rounded-2xl bg-[var(--bg-secondary)] p-4">
              <p className="text-xs text-[var(--text-muted)]">{dict.loyalty.vipLevel}</p>
              <p className="text-lg font-bold text-[#b89550]">{loyalty?.vipLevel || 'Bronze'}</p>
              <p className="mt-2 text-xs text-[var(--text-muted)]">{dict.loyalty.balance}</p>
              <p className="text-xl font-bold">{formatPrice(loyalty?.balance || 0)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--border-color)] p-3 text-xs">
              <p className="text-[var(--text-muted)]">{dict.loyalty.referralCode}</p>
              <div className="mt-1 flex items-center justify-between">
                <span className="font-mono font-bold">{referralCode || 'LXGUEST'}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(
                      `https://t.me/${process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || 'luxury_fashion_bot'}?start=ref_${referralCode}`
                    );
                    notify('✅ Referral link copied');
                  }}
                  className="text-[#b89550]"
                >
                  {dict.loyalty.copyLink}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex gap-2">
                <input
                  value={giftCardInput}
                  onChange={(e) => setGiftCardInput(e.target.value)}
                  placeholder="LUX-GIFT-500K"
                  className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch<{
                      ok: boolean;
                      giftCard?: { currentBalance: number };
                      error?: string;
                    }>('/api/loyalty', {
                      method: 'POST',
                      body: JSON.stringify({ giftCardCode: giftCardInput }),
                    });
                    setGiftCardResult(
                      res.ok && res.giftCard
                        ? `Balance: ${formatPrice(res.giftCard.currentBalance)}`
                        : res.error || 'Not found'
                    );
                  }}
                  className="rounded-xl bg-[#b89550] px-3 py-2 text-xs font-semibold text-black"
                >
                  <Gift className="h-4 w-4" />
                </button>
              </div>
              {giftCardResult && (
                <p className="flex items-center gap-1 text-xs text-emerald-500">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {giftCardResult}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
