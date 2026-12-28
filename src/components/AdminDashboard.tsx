'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Boxes,
  Building2,
  CreditCard,
  Download,
  FileSpreadsheet,
  Lock,
  Megaphone,
  Package,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Sun,
  Moon,
  Truck,
  Users,
} from 'lucide-react';
import type {
  Admin,
  AdminRole,
  AuditLog,
  Branch,
  Category,
  Expense,
  Language,
  Order,
  OrderStatus,
  PromoCode,
  ReturnRequest,
  Supplier,
} from '@/types';
import { apiFetch, getTelegramWebApp } from '@/lib/client-api';
import { formatDate, formatPrice } from '@/lib/format';
import { getDictionary, tText } from '@/lib/i18n';
import type { EnrichedProduct } from './ProductCard';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'products'
  | 'inventory'
  | 'finance'
  | 'delivery'
  | 'suppliers'
  | 'marketing'
  | 'returns'
  | 'admins'
  | 'audit'
  | 'ai';

const COLOR_HEX_MAP: Record<string, string> = {
  black: '#111111',
  qora: '#111111',
  черный: '#111111',
  чёрный: '#111111',
  white: '#F5F5F5',
  oq: '#F5F5F5',
  белый: '#F5F5F5',
  red: '#DC2626',
  qizil: '#DC2626',
  красный: '#DC2626',
  blue: '#2563EB',
  "ko'k": '#2563EB',
  'ko‘k': '#2563EB',
  синий: '#2563EB',
  navy: '#1E3A5F',
  "to'q ko'k": '#1E3A5F',
  бежевый: '#D6C5A9',
  beige: '#D6C5A9',
  bej: '#D6C5A9',
  cream: '#EFECE6',
  krem: '#EFECE6',
  кремовый: '#EFECE6',
  green: '#16A34A',
  yashil: '#16A34A',
  зеленый: '#16A34A',
  зелёный: '#16A34A',
  brown: '#78350F',
  jigarrang: '#78350F',
  коричневый: '#78350F',
  gray: '#6B7280',
  grey: '#6B7280',
  kulrang: '#6B7280',
  серый: '#6B7280',
  gold: '#B89550',
  oltin: '#B89550',
  золотой: '#B89550',
  pink: '#EC4899',
  pushti: '#EC4899',
  розовый: '#EC4899',
  yellow: '#EAB308',
  sariq: '#EAB308',
  желтый: '#EAB308',
  жёлтый: '#EAB308',
  purple: '#7C3AED',
  binafsha: '#7C3AED',
  фиолетовый: '#7C3AED',
  orange: '#EA580C',
  olovrang: '#EA580C',
  оранжевый: '#EA580C',
};

function resolveColorHex(colorName: string): string {
  const trimmed = colorName.trim();
  if (/^#[0-9a-fA-F]{3,6}$/.test(trimmed)) return trimmed;
  return COLOR_HEX_MAP[trimmed.toLowerCase()] || '#111111';
}

function compressImageToDataUrl(file: File, maxDim = 900, quality = 0.78): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      if (!rawUrl) {
        resolve('');
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(rawUrl);
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        } catch {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

export function AdminDashboard() {
  const [lang, setLang] = useState<Language>('uz');
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [authorized, setAuthorized] = useState(false);
  const [currentAdmin, setCurrentAdmin] = useState<Admin | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Dashboard data
  const [kpis, setKpis] = useState<Record<string, number>>({});
  const [dailyChart, setDailyChart] = useState<Array<{ label: string; revenue: number }>>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [products, setProducts] = useState<EnrichedProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [stockMatrix, setStockMatrix] = useState<
    Array<{
      productId: string;
      variantId: string;
      productName: { uz: string; ru: string; en: string };
      skuVariant: string;
      size: string;
      color: string;
      stock: number;
      isLowStock: boolean;
      isOutOfStock: boolean;
    }>
  >([]);
  const [valuation, setValuation] = useState({ totalCostValuation: 0, totalRetailValuation: 0 });
  const [finance, setFinance] = useState<{
    summary: Record<string, number>;
    expenses: Expense[];
  }>({ summary: {}, expenses: [] });
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [adminsList, setAdminsList] = useState<Admin[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [returns, setReturns] = useState<ReturnRequest[]>([]);
  const [deliveries, setDeliveries] = useState<
    Array<{
      id: string;
      orderId: string;
      orderNumber?: string;
      customerName?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      status: string;
      courierName: string;
    }>
  >([]);

  // Forms
  const [newProdSku, setNewProdSku] = useState('');
  const [newProdNameUz, setNewProdNameUz] = useState('');
  const [newProdNameRu, setNewProdNameRu] = useState('');
  const [newProdNameEn, setNewProdNameEn] = useState('');
  const [newProdDescUz, setNewProdDescUz] = useState('');
  const [newProdDescRu, setNewProdDescRu] = useState('');
  const [newProdDescEn, setNewProdDescEn] = useState('');
  const [newProdBrand, setNewProdBrand] = useState('LUXURY ATELIER');
  const [newProdMaterial, setNewProdMaterial] = useState('');
  const [newProdPrice, setNewProdPrice] = useState(35);
  const [newProdCost, setNewProdCost] = useState(15);
  const [newProdDiscount, setNewProdDiscount] = useState(0);
  const [newProdStock, setNewProdStock] = useState(10);
  const [newProdSize, setNewProdSize] = useState('M');
  const [newProdColor, setNewProdColor] = useState('Black');
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [newProdCat, setNewProdCat] = useState('cat-tshirts');
  const [newProdImg, setNewProdImg] = useState(
    'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=85'
  );
  const [newProdImages, setNewProdImages] = useState<string[]>([]);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);

  const [expCategory, setExpCategory] = useState<Expense['category']>('marketing');
  const [expAmount, setExpAmount] = useState(10);
  const [expDesc, setExpDesc] = useState('');

  const [newAdminTgId, setNewAdminTgId] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('MANAGER');

  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoType, setNewPromoType] = useState<'percentage' | 'fixed'>('percentage');
  const [newPromoVal, setNewPromoVal] = useState(15);
  const [newPromoMinOrder, setNewPromoMinOrder] = useState(0);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiReply, setAiReply] = useState('');
  const [newSupName, setNewSupName] = useState('');
  const [newSupPhone, setNewSupPhone] = useState('');
  const [newBranchName, setNewBranchName] = useState('');
  const [newBranchCode, setNewBranchCode] = useState('');
  const [newCatUz, setNewCatUz] = useState('');
  const [newCatRu, setNewCatRu] = useState('');
  const [settingCardNumber, setSettingCardNumber] = useState('5614 6835 1394 1807');
  const [settingCardHolder, setSettingCardHolder] = useState('Mohirabonu');
  const [settingFreeDelivery, setSettingFreeDelivery] = useState(50);

  const dict = getDictionary(lang);
  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const downloadReport = async (type: 'sales' | 'inventory' | 'finance' | 'audit', format: 'xlsx' | 'pdf') => {
    const initData = getTelegramWebApp()?.initData || '';
    const res = await fetch(`/api/admin/reports/export?type=${type}&format=${format}`, {
      headers: initData ? { 'x-telegram-init-data': initData } : {},
    });
    if (!res.ok) {
      notify('❌ Hisobotni yuklashda xatolik');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${type}-report.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    notify(`✅ ${type}-report.${format} yuklandi`);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const dash = await apiFetch<{
      ok: boolean;
      currentAdmin?: Admin;
      kpis?: Record<string, number>;
      dailyChart?: Array<{ label: string; revenue: number }>;
      auditLogs?: AuditLog[];
    }>('/api/admin/dashboard');

    if (!dash.ok || !dash.currentAdmin) {
      setAuthorized(false);
      setLoading(false);
      return;
    }

    setAuthorized(true);
    setCurrentAdmin(dash.currentAdmin);
    setKpis(dash.kpis || {});
    setDailyChart(dash.dailyChart || []);
    setAuditLogs(dash.auditLogs || []);

    const [ordRes, prodRes, catRes, invRes, finRes, sbRes, delRes, mktRes, retRes, admRes] =
      await Promise.all([
        apiFetch<{ ok: boolean; orders: Order[] }>('/api/orders?scope=admin'),
        apiFetch<{ ok: boolean; products: EnrichedProduct[] }>('/api/products?limit=100'),
        apiFetch<{ ok: boolean; categories: Category[] }>('/api/categories'),
        apiFetch<{
          ok: boolean;
          stockMatrix: typeof stockMatrix;
          valuation: typeof valuation;
        }>('/api/admin/inventory'),
        apiFetch<{ ok: boolean; summary: Record<string, number>; expenses: Expense[] }>(
          '/api/admin/finance'
        ),
        apiFetch<{ ok: boolean; suppliers: Supplier[]; branches: Branch[] }>(
          '/api/admin/suppliers-branches'
        ),
        apiFetch<{ ok: boolean; assignments: typeof deliveries }>('/api/admin/delivery'),
        apiFetch<{ ok: boolean; promoCodes: PromoCode[] }>('/api/admin/marketing'),
        apiFetch<{ ok: boolean; requests: ReturnRequest[] }>('/api/returns?scope=admin'),
        apiFetch<{ ok: boolean; admins: Admin[] }>('/api/admin/admins'),
      ]);

    if (ordRes.ok) setOrders(ordRes.orders || []);
    if (prodRes.ok) setProducts(prodRes.products || []);
    if (catRes.ok) setCategories(catRes.categories || []);
    if (invRes.ok) {
      setStockMatrix(invRes.stockMatrix || []);
      if (invRes.valuation) setValuation(invRes.valuation);
    }
    if (finRes.ok) setFinance({ summary: finRes.summary || {}, expenses: finRes.expenses || [] });
    if (sbRes.ok) {
      setSuppliers(sbRes.suppliers || []);
      setBranches(sbRes.branches || []);
    }
    if (delRes.ok) setDeliveries(delRes.assignments || []);
    if (mktRes.ok) setPromos(mktRes.promoCodes || []);
    if (retRes.ok) setReturns(retRes.requests || []);
    if (admRes.ok) setAdminsList(admRes.admins || []);
    setLoading(false);
  }, []);

  useEffect(() => {
    getTelegramWebApp()?.ready?.();
    getTelegramWebApp()?.expand?.();
    const savedLang = window.localStorage.getItem('luxury_admin_lang') as Language | null;
    if (savedLang && ['uz', 'ru'].includes(savedLang)) setLang(savedLang);
    const savedTheme = window.localStorage.getItem('luxury_theme');
    if (savedTheme === 'light') document.documentElement.classList.remove('dark');
    else if (savedTheme === 'dark') document.documentElement.classList.add('dark');
    loadAll();
  }, [loadAll]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--bg-primary)] text-sm">
        Loading Executive Dashboard...
      </div>
    );
  }

  if (!authorized) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--bg-primary)] p-6 text-center">
        <Lock className="h-12 w-12 text-[#b89550]" />
        <h1 className="font-editorial mt-4 text-2xl font-bold">LUXURY FASHION ADMIN</h1>
        <p className="mt-2 max-w-md text-sm text-[var(--text-muted)]">
          {dict.admin.unauthorized}
        </p>
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Server-verified Telegram WebApp initData required (Super Admin ID: 8682932384).
        </p>
      </div>
    );
  }

  const maxRev = Math.max(1, ...dailyChart.map((d) => d.revenue));

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] pb-16">
      {toast && (
        <div className="fixed left-1/2 top-4 z-50 -translate-x-1/2 rounded-full bg-[#b89550] px-4 py-2 text-xs font-semibold text-black shadow-lg">
          {toast}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[var(--border-color)] bg-[var(--bg-primary)]/95 px-4 py-3 backdrop-blur-md">
        <div>
          <h1 className="font-editorial text-lg font-bold tracking-wider">LUXURY ADMIN</h1>
          <p className="text-[11px] text-[#b89550]">
            {currentAdmin?.name} • {currentAdmin?.role}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const isDark = document.documentElement.classList.toggle('dark');
              window.localStorage.setItem('luxury_theme', isDark ? 'dark' : 'light');
            }}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)]"
            aria-label="Toggle theme"
          >
            <Sun className="hidden h-4 w-4 text-[#b89550] dark:block" />
            <Moon className="block h-4 w-4 dark:hidden" />
          </button>
          <select
            value={lang}
            onChange={(e) => {
              const nextLang = e.target.value as Language;
              setLang(nextLang);
              window.localStorage.setItem('luxury_admin_lang', nextLang);
            }}
            className="rounded-lg border border-[var(--border-color)] bg-[var(--bg-card)] px-2 py-1 text-xs"
          >
            <option value="uz">UZ</option>
            <option value="ru">RU</option>
          </select>
        </div>
      </header>

      {/* Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto border-b border-[var(--border-color)] px-4 py-2.5 no-scrollbar">
        {(
          [
            ['overview', BarChart3, dict.admin.overview],
            ['orders', Package, dict.admin.orders],
            ['products', Boxes, dict.admin.products],
            ['inventory', Boxes, dict.admin.inventory],
            ['finance', CreditCard, dict.admin.finance],
            ['delivery', Truck, dict.admin.delivery],
            ['suppliers', Building2, dict.admin.suppliers],
            ['marketing', Megaphone, dict.admin.marketing],
            ['returns', RotateCcw, dict.admin.returns],
            ['admins', Users, dict.admin.admins],
            ['audit', Shield, dict.admin.audit],
            ['ai', Sparkles, dict.admin.aiAnalyst],
          ] as Array<[AdminTab, typeof BarChart3, string]>
        ).map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              tab === id
                ? 'bg-[#b89550] text-black'
                : 'border border-[var(--border-color)] bg-[var(--bg-card)]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      <main className="mx-auto max-w-6xl space-y-6 p-4">
        {/* OVERVIEW */}
        {tab === 'overview' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(lang === 'ru'
                ? [
                    ['Общая выручка', formatPrice(kpis.totalRevenue || 0)],
                    ['Продажи сегодня', formatPrice(kpis.todaySales || 0)],
                    ['Всего заказов', String(kpis.totalOrders || 0)],
                    ['Ожидают', String(kpis.pendingOrders || 0)],
                    ['Выручка за месяц', formatPrice(kpis.monthlyRevenue || 0)],
                    ['Клиенты', String(kpis.totalCustomers || 0)],
                    ['Активные товары', String(kpis.totalProducts || 0)],
                    ['Мало на складе', String(kpis.lowStockCount || 0)],
                  ]
                : [
                    ['Jami tushum', formatPrice(kpis.totalRevenue || 0)],
                    ['Bugungi sotuv', formatPrice(kpis.todaySales || 0)],
                    ['Jami buyurtmalar', String(kpis.totalOrders || 0)],
                    ['Kutilayotgan', String(kpis.pendingOrders || 0)],
                    ['Oylik tushum', formatPrice(kpis.monthlyRevenue || 0)],
                    ['Mijozlar', String(kpis.totalCustomers || 0)],
                    ['Faol mahsulotlar', String(kpis.totalProducts || 0)],
                    ['Kam qolganlar', String(kpis.lowStockCount || 0)],
                  ]
              ).map(([label, val]) => (
                <div
                  key={label}
                  className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4"
                >
                  <p className="text-[11px] text-[var(--text-muted)]">{label}</p>
                  <p className="mt-1 text-lg font-bold">{val}</p>
                </div>
              ))}
            </div>

            {/* 7-Day Sales Chart */}
            <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <h2 className="mb-4 text-sm font-semibold">
                {lang === 'ru' ? 'Продажи за 7 дней' : '7 kunlik sotuvlar'}
              </h2>
              <div className="flex h-36 items-end gap-2">
                {dailyChart.map((d) => (
                  <div key={d.label} className="flex flex-1 flex-col items-center gap-1">
                    <div
                      className="w-full rounded-t-lg bg-[#b89550]"
                      style={{ height: `${Math.max(6, (d.revenue / maxRev) * 100)}%` }}
                    />
                    <span className="text-[10px] text-[var(--text-muted)]">{d.label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Reports Export */}
            <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <span className="mr-2 self-center text-xs font-semibold">{dict.admin.reports}:</span>
              {(['sales', 'inventory', 'finance', 'audit'] as const).map((rtype) => (
                <div key={rtype} className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => downloadReport(rtype, 'xlsx')}
                    className="flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-xs hover:border-[#b89550]"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-500" />
                    {rtype}.xlsx
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadReport(rtype, 'pdf')}
                    className="flex items-center gap-1 rounded-lg border border-[var(--border-color)] px-2.5 py-1.5 text-xs hover:border-[#b89550]"
                  >
                    <Download className="h-3.5 w-3.5 text-[#b89550]" />
                    {rtype}.pdf
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ORDERS */}
        {tab === 'orders' && (
          <div className="space-y-3">
            {orders.map((o) => (
              <div
                key={o.id}
                className="flex flex-col justify-between gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:flex-row sm:items-center"
              >
                <div>
                  <p className="text-sm font-bold">
                    #{o.orderNumber} — {o.customerName} ({o.customerPhone})
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    {o.address} • {formatPrice(o.totalAmount)} • {o.paymentMethod.toUpperCase()}
                  </p>
                  {o.latitude && o.longitude && (
                    <a
                      href={`https://maps.google.com/?q=${o.latitude},${o.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mr-3 text-xs text-[#b89550] underline"
                    >
                      Open GPS on Map
                    </a>
                  )}
                  {o.receiptImageUrl && (
                    <a
                      href={o.receiptImageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs text-emerald-500 underline"
                    >
                      View Payment Receipt
                    </a>
                  )}
                </div>
                <select
                  value={o.status}
                  onChange={async (e) => {
                    const status = e.target.value as OrderStatus;
                    await apiFetch(`/api/orders/${o.id}`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status }),
                    });
                    notify('✅ Order updated');
                    loadAll();
                  }}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs font-medium"
                >
                  {(['new', 'confirmed', 'processing', 'ready', 'shipping', 'delivered', 'cancelled'] as const).map(
                    (st) => (
                      <option key={st} value={st}>{st.toUpperCase()}</option>
                    )
                  )}
                </select>
              </div>
            ))}
          </div>
        )}

        {/* PRODUCTS */}
        {tab === 'products' && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 sm:grid-cols-3">
              <input value={newProdSku} onChange={(e) => setNewProdSku(e.target.value)} placeholder="SKU (e.g. LX-099)" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <input value={newProdBrand} onChange={(e) => setNewProdBrand(e.target.value)} placeholder="Brand" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <input value={newProdMaterial} onChange={(e) => setNewProdMaterial(e.target.value)} placeholder="Material (e.g. 100% Cotton)" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <input value={newProdNameUz} onChange={(e) => setNewProdNameUz(e.target.value)} placeholder="Nomi (UZ)" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <input value={newProdNameRu} onChange={(e) => setNewProdNameRu(e.target.value)} placeholder="Название (RU)" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <textarea value={newProdDescUz} onChange={(e) => setNewProdDescUz(e.target.value)} placeholder="Tavsif (UZ)" rows={2} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <textarea value={newProdDescRu} onChange={(e) => setNewProdDescRu(e.target.value)} placeholder="Описание (RU)" rows={2} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <div>
                <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Sotish narxi ($)</label>
                <input type="number" value={newProdPrice} onChange={(e) => setNewProdPrice(Number(e.target.value))} placeholder="Narxi ($)" className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Tannarxi ($)</label>
                <input type="number" value={newProdCost} onChange={(e) => setNewProdCost(Number(e.target.value))} placeholder="Tannarxi ($)" className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Chegirma (%)</label>
                <input type="number" value={newProdDiscount} onChange={(e) => setNewProdDiscount(Number(e.target.value))} placeholder="Chegirma (%)" className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Ombordagi soni (dona)</label>
                <input type="number" value={newProdStock} onChange={(e) => setNewProdStock(Math.max(0, Number(e.target.value)))} placeholder="Soni (dona)" className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-[var(--text-muted)]">O‘lchamlar (vergul bilan)</label>
                <input value={newProdSize} onChange={(e) => setNewProdSize(e.target.value)} placeholder="Masalan: M, L, XL yoki 40, 41" className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="mb-1 block text-[10px] text-[var(--text-muted)]">Ranglar (vergul bilan)</label>
                <input value={newProdColor} onChange={(e) => setNewProdColor(e.target.value)} placeholder="Masalan: Black, White" className="w-full rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              </div>
              <select value={newProdCat} onChange={(e) => setNewProdCat(e.target.value)} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs">
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{tText(c.name, lang)}</option>
                ))}
              </select>
              <input value={newProdImg} onChange={(e) => setNewProdImg(e.target.value)} placeholder="Image URL (ixtiyoriy)" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#b89550] bg-[var(--bg-primary)] px-3 py-2 text-xs font-medium text-[#b89550]">
                📷 Galereyadan rasm tanlash ({newProdImages.length})
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={async (e) => {
                    const files = Array.from(e.target.files || []);
                    e.target.value = '';
                    for (const file of files) {
                      const compressed = await compressImageToDataUrl(file);
                      if (compressed) setNewProdImages((prev) => [...prev, compressed]);
                    }
                  }}
                  className="hidden"
                />
              </label>
              {newProdImages.length > 0 && (
                <div className="col-span-full flex flex-wrap gap-2">
                  {newProdImages.map((img, idx) => (
                    <div key={idx} className="relative h-14 w-14 overflow-hidden rounded-lg border border-[var(--border-color)]">
                      <img src={img} alt="" className="h-full w-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setNewProdImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute right-0.5 top-0.5 rounded-full bg-black/70 px-1 text-[10px] text-white"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="col-span-full flex gap-2">
                <button
                  type="button"
                  disabled={savingProduct}
                  onClick={async () => {
                    if (savingProduct) return;
                    const imagesToSend =
                      newProdImages.length > 0
                        ? newProdImages
                        : newProdImg.trim()
                          ? [newProdImg.trim()]
                          : [];
                    if (imagesToSend.length === 0) {
                      notify(lang === 'ru' ? '❌ Добавьте фото или URL' : '❌ Kamida 1 ta rasm yoki Image URL kiriting');
                      return;
                    }
                    const sizes = newProdSize
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const colors = newProdColor
                      .split(',')
                      .map((c) => c.trim())
                      .filter(Boolean);
                    const finalSizes = sizes.length > 0 ? Array.from(new Set(sizes)) : ['M'];
                    const finalColors = colors.length > 0 ? Array.from(new Set(colors)) : ['Black'];
                    const safeStock = Number.isFinite(newProdStock) ? Math.max(0, Math.round(newProdStock)) : 0;
                    const builtVariants = finalSizes.flatMap((size) =>
                      finalColors.map((color) => ({
                        size,
                        color,
                        colorHex: resolveColorHex(color),
                        stock: safeStock,
                      }))
                    );
                    const existingProduct = editingProductId ? products.find((item) => item.id === editingProductId) : undefined;
                    const variantsPayload = builtVariants.map((bv) => {
                      const existing = existingProduct?.variants.find(
                        (v) => v.size.toLowerCase() === bv.size.toLowerCase() && v.color.toLowerCase() === bv.color.toLowerCase()
                      );
                      if (existing && safeStock === (existingProduct?.variants[0]?.stock ?? safeStock)) {
                        return existing;
                      }
                      return existing ? { ...existing, stock: bv.stock } : bv;
                    });

                    const validCategoryId = categories.some((c) => c.id === newProdCat)
                      ? newProdCat
                      : categories[0]?.id || newProdCat || 'cat-tshirts';

                    const payload = {
                      sku: (newProdSku || '').trim() || `LX-${Date.now()}`,
                      categoryId: validCategoryId,
                      brand: (newProdBrand || '').trim() || 'LUXURY ATELIER',
                      material: newProdMaterial,
                      price: Number.isFinite(newProdPrice) ? Math.max(0, newProdPrice) : 0,
                      costPrice: Number.isFinite(newProdCost) ? Math.max(0, newProdCost) : 0,
                      discountPercent: Number.isFinite(newProdDiscount) ? Math.min(95, Math.max(0, newProdDiscount)) : 0,
                      name: { uz: newProdNameUz || 'Yangi mahsulot', ru: newProdNameRu || newProdNameUz || 'Новинка', en: newProdNameEn || newProdNameUz || 'New Item' },
                      description: { uz: newProdDescUz, ru: newProdDescRu || newProdDescUz, en: newProdDescEn || newProdDescUz },
                      images: imagesToSend,
                      variants: variantsPayload,
                    };

                    setSavingProduct(true);
                    try {
                      const res = editingProductId
                        ? await apiFetch<{ ok: boolean; error?: unknown }>(`/api/products/${editingProductId}`, {
                            method: 'PATCH',
                            body: JSON.stringify(payload),
                          })
                        : await apiFetch<{ ok: boolean; error?: unknown }>('/api/products', {
                            method: 'POST',
                            body: JSON.stringify(payload),
                          });

                      if (res.ok) {
                        setEditingProductId(null);
                        setNewProdSku('');
                        setNewProdNameUz('');
                        setNewProdNameRu('');
                        setNewProdNameEn('');
                        setNewProdDescUz('');
                        setNewProdDescRu('');
                        setNewProdDescEn('');
                        setNewProdMaterial('');
                        setNewProdDiscount(0);
                        setNewProdImages([]);
                        notify(editingProductId ? '✅ Mahsulot yangilandi' : '✅ Mahsulot qo‘shildi');
                        loadAll();
                      } else {
                        const errMsg = typeof res.error === 'string' ? res.error : JSON.stringify(res.error || 'Server error');
                        notify(`❌ Xatolik: ${errMsg.slice(0, 90)}`);
                      }
                    } catch (err) {
                      notify(`❌ Ulanish xatosi: ${err instanceof Error ? err.message : 'Xatolik'}`);
                    } finally {
                      setSavingProduct(false);
                    }
                  }}
                  className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#b89550] py-2.5 text-xs font-semibold text-black disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" />{' '}
                  {savingProduct
                    ? lang === 'ru'
                      ? 'Сохранение...'
                      : 'Saqlanmoqda...'
                    : editingProductId
                      ? lang === 'ru'
                        ? 'Сохранить'
                        : 'Saqlash'
                      : lang === 'ru'
                        ? 'Добавить товар'
                        : 'Mahsulot qo‘shish'}
                </button>
                {editingProductId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingProductId(null);
                      setNewProdSku('');
                      setNewProdNameUz('');
                      setNewProdNameRu('');
                      setNewProdNameEn('');
                      setNewProdDescUz('');
                      setNewProdDescRu('');
                      setNewProdDescEn('');
                      setNewProdImages([]);
                    }}
                    className="rounded-xl border border-[var(--border-color)] px-4 py-2 text-xs"
                  >
                    Bekor qilish
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {products.map((p) => (
                <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3">
                  <img src={p.images[0]} alt="" className="h-16 w-14 rounded-xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">{tText(p.name, lang)}</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{p.sku} • {formatPrice(p.price)}</p>
                    <p className="truncate text-[10px] text-[var(--text-muted)]">{tText(p.description, lang)}</p>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductId(p.id);
                        setNewProdSku(p.sku);
                        setNewProdBrand(p.brand);
                        setNewProdMaterial(p.material);
                        setNewProdNameUz(p.name.uz);
                        setNewProdNameRu(p.name.ru);
                        setNewProdNameEn(p.name.en);
                        setNewProdDescUz(p.description.uz);
                        setNewProdDescRu(p.description.ru);
                        setNewProdDescEn(p.description.en);
                        setNewProdPrice(p.price);
                        setNewProdCost(p.costPrice);
                        setNewProdDiscount(p.discountPercent);
                        setNewProdCat(p.categoryId);
                        setNewProdImages(p.images);
                        const uniqueSizes = Array.from(new Set((p.variants || []).map((v) => v.size).filter(Boolean)));
                        const uniqueColors = Array.from(new Set((p.variants || []).map((v) => v.color).filter(Boolean)));
                        setNewProdSize(uniqueSizes.join(', ') || 'M');
                        setNewProdColor(uniqueColors.join(', ') || 'Black');
                        setNewProdStock(p.variants?.[0]?.stock ?? 10);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="rounded-lg border border-[#b89550] px-2.5 py-1 text-xs text-[#b89550]"
                    >
                      {lang === 'ru' ? 'Изм.' : 'Tahrirlash'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await apiFetch(`/api/products/${p.id}`, { method: 'DELETE' });
                        notify('🗑 Deleted');
                        loadAll();
                      }}
                      className="rounded-lg bg-red-500/15 px-2.5 py-1 text-xs text-red-500"
                    >
                      {lang === 'ru' ? 'Удалить' : 'O‘chirish'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* INVENTORY */}
        {tab === 'inventory' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
                <p className="text-xs text-[var(--text-muted)]">
                  {lang === 'ru' ? 'Себестоимость склада' : 'Ombor tannarxi'}
                </p>
                <p className="text-lg font-bold">{formatPrice(valuation.totalCostValuation)}</p>
              </div>
              <div className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
                <p className="text-xs text-[var(--text-muted)]">
                  {lang === 'ru' ? 'Розничная стоимость' : 'Sotuv qiymati'}
                </p>
                <p className="text-lg font-bold text-[#b89550]">{formatPrice(valuation.totalRetailValuation)}</p>
              </div>
            </div>
            <div className="space-y-2">
              {stockMatrix.map((row) => (
                <div key={row.variantId} className="flex items-center justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3 text-xs">
                  <div>
                    <p className="font-semibold">{tText(row.productName, lang)} ({row.size} / {row.color})</p>
                    <p className="text-[11px] text-[var(--text-muted)]">{row.skuVariant}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`font-bold ${row.isOutOfStock ? 'text-red-500' : row.isLowStock ? 'text-amber-500' : 'text-emerald-500'}`}>
                      {row.stock} pcs
                    </span>
                    <input
                      type="number"
                      min={0}
                      value={stockDrafts[row.variantId] ?? row.stock}
                      onChange={(e) =>
                        setStockDrafts((prev) => ({
                          ...prev,
                          [row.variantId]: Math.max(0, Number(e.target.value)),
                        }))
                      }
                      className="w-16 rounded-lg border border-[var(--border-color)] bg-[var(--bg-primary)] px-2 py-1 text-center text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const targetQty = stockDrafts[row.variantId] ?? row.stock;
                        await apiFetch('/api/admin/inventory', {
                          method: 'POST',
                          body: JSON.stringify({
                            productId: row.productId,
                            variantId: row.variantId,
                            transactionType: 'set',
                            quantity: targetQty,
                            note: `Set stock to ${targetQty}`,
                          }),
                        });
                        notify(`✅ Soni saqlandi: ${targetQty} ta`);
                        loadAll();
                      }}
                      className="rounded-lg bg-[#b89550] px-2.5 py-1 font-semibold text-black"
                    >
                      Saqlash
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FINANCE */}
        {tab === 'finance' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {(lang === 'ru'
                ? [
                    ['Общий доход', formatPrice(finance.summary.totalIncome || 0)],
                    ['Себестоимость', formatPrice(finance.summary.totalCogs || 0)],
                    ['Расходы', formatPrice(finance.summary.manualExpensesTotal || 0)],
                    ['Чистая прибыль', formatPrice(finance.summary.netProfit || 0)],
                  ]
                : [
                    ['Jami tushum', formatPrice(finance.summary.totalIncome || 0)],
                    ['Tannarx', formatPrice(finance.summary.totalCogs || 0)],
                    ['Xarajatlar', formatPrice(finance.summary.manualExpensesTotal || 0)],
                    ['Sof foyda', formatPrice(finance.summary.netProfit || 0)],
                  ]
              ).map(([k, v]) => (
                <div key={k} className="rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
                  <p className="text-xs text-[var(--text-muted)]">{k}</p>
                  <p className="mt-1 text-lg font-bold">{v}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <select value={expCategory} onChange={(e) => setExpCategory(e.target.value as Expense['category'])} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs">
                <option value="product_purchase">Product Purchase</option>
                <option value="delivery">Delivery</option>
                <option value="marketing">Marketing</option>
                <option value="salary">Salary</option>
                <option value="rent">Rent</option>
                <option value="other">Other</option>
              </select>
              <input type="number" value={expAmount} onChange={(e) => setExpAmount(Number(e.target.value))} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <input value={expDesc} onChange={(e) => setExpDesc(e.target.value)} placeholder="Description" className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch<{ ok: boolean }>('/api/admin/finance', {
                    method: 'POST',
                    body: JSON.stringify({ category: expCategory, amount: expAmount, description: expDesc || 'Expense' }),
                  });
                  if (res.ok) {
                    setExpDesc('');
                    notify('✅ Expense recorded');
                    loadAll();
                  }
                }}
                className="rounded-xl bg-[#b89550] px-4 py-2 text-xs font-semibold text-black"
              >
                Add Expense
              </button>
            </div>
          </div>
        )}

        {/* DELIVERY */}
        {tab === 'delivery' && (
          <div className="space-y-3">
            {deliveries.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 text-xs">
                <div>
                  <p className="font-bold">#{d.orderNumber} — {d.customerName}</p>
                  <p className="text-[var(--text-muted)]">{d.address}</p>
                </div>
                <select
                  value={d.status}
                  onChange={async (e) => {
                    await apiFetch('/api/admin/delivery', {
                      method: 'PATCH',
                      body: JSON.stringify({ assignmentId: d.id, status: e.target.value }),
                    });
                    notify('✅ Delivery updated');
                    loadAll();
                  }}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2"
                >
                  {['assigned', 'picked_up', 'in_transit', 'delivered', 'failed'].map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {/* SUPPLIERS & BRANCHES */}
        {tab === 'suppliers' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <h3 className="text-sm font-semibold">Suppliers</h3>
              <div className="flex gap-2">
                <input value={newSupName} onChange={(e) => setNewSupName(e.target.value)} placeholder="Name" className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-xs" />
                <input value={newSupPhone} onChange={(e) => setNewSupPhone(e.target.value)} placeholder="Phone" className="w-28 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-xs" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newSupName || !newSupPhone) return;
                    await apiFetch('/api/admin/suppliers-branches', {
                      method: 'POST',
                      body: JSON.stringify({ entity: 'supplier', name: newSupName, phone: newSupPhone }),
                    });
                    setNewSupName('');
                    setNewSupPhone('');
                    notify('✅ Supplier added');
                    loadAll();
                  }}
                  className="rounded-xl bg-[#b89550] px-3 py-1.5 text-xs font-semibold text-black"
                >
                  +
                </button>
              </div>
              {suppliers.map((s) => (
                <div key={s.id} className="rounded-xl border border-[var(--border-color)] p-3 text-xs">
                  <p className="font-bold">{s.name}</p>
                  <p className="text-[var(--text-muted)]">{s.phone} • Debt: {formatPrice(s.debtAmount)}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <h3 className="text-sm font-semibold">Branches</h3>
              <div className="flex gap-2">
                <input value={newBranchName} onChange={(e) => setNewBranchName(e.target.value)} placeholder="Branch Name" className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-xs" />
                <input value={newBranchCode} onChange={(e) => setNewBranchCode(e.target.value)} placeholder="Code" className="w-24 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-2.5 py-1.5 text-xs" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newBranchName || !newBranchCode) return;
                    await apiFetch('/api/admin/suppliers-branches', {
                      method: 'POST',
                      body: JSON.stringify({ entity: 'branch', name: newBranchName, code: newBranchCode }),
                    });
                    setNewBranchName('');
                    setNewBranchCode('');
                    notify('✅ Branch added');
                    loadAll();
                  }}
                  className="rounded-xl bg-[#b89550] px-3 py-1.5 text-xs font-semibold text-black"
                >
                  +
                </button>
              </div>
              {branches.map((b) => (
                <div key={b.id} className="rounded-xl border border-[var(--border-color)] p-3 text-xs">
                  <p className="font-bold">{b.name} ({b.code})</p>
                  <p className="text-[var(--text-muted)]">{b.address}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* MARKETING & STORE SETTINGS */}
        {tab === 'marketing' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <input value={newPromoCode} onChange={(e) => setNewPromoCode(e.target.value)} placeholder="PROMO20" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <select value={newPromoType} onChange={(e) => setNewPromoType(e.target.value as 'percentage' | 'fixed')} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs">
                <option value="percentage">%</option>
                <option value="fixed">USD</option>
              </select>
              <input type="number" value={newPromoVal} onChange={(e) => setNewPromoVal(Number(e.target.value))} placeholder="Qiymat" className="w-24 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <input type="number" value={newPromoMinOrder} onChange={(e) => setNewPromoMinOrder(Number(e.target.value))} placeholder="Min $" className="w-28 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              <button
                type="button"
                onClick={async () => {
                  if (!newPromoCode.trim()) return;
                  await apiFetch('/api/admin/marketing', {
                    method: 'POST',
                    body: JSON.stringify({
                      entity: 'promo',
                      payload: {
                        code: newPromoCode,
                        discountType: newPromoType,
                        discountValue: newPromoVal,
                        minOrderAmount: newPromoMinOrder,
                      },
                    }),
                  });
                  setNewPromoCode('');
                  notify(lang === 'ru' ? '✅ Промокод создан' : '✅ Promokod yaratildi');
                  loadAll();
                }}
                className="rounded-xl bg-[#b89550] px-4 py-2 text-xs font-semibold text-black"
              >
                {lang === 'ru' ? 'Создать промокод' : 'Promokod yaratish'}
              </button>
            </div>
            <div className="space-y-2">
              {promos.map((p) => (
                <div key={p.id} className="flex justify-between rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3 text-xs">
                  <span className="font-mono font-bold">{p.code}</span>
                  <span>{p.discountValue}{p.discountType === 'percentage' ? '%' : '$'} ({lang === 'ru' ? 'Использовано' : 'Ishlatildi'}: {p.usedCount})</span>
                </div>
              ))}
            </div>

            {/* Store Card & Delivery Settings */}
            <div className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#b89550]">
                {lang === 'ru' ? 'Настройки карты и доставки' : 'Karta va yetkazib berish sozlamalari'}
              </h3>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input value={settingCardNumber} onChange={(e) => setSettingCardNumber(e.target.value)} placeholder="Karta raqami" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
                <input value={settingCardHolder} onChange={(e) => setSettingCardHolder(e.target.value)} placeholder="Karta egasi" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
                <input type="number" value={settingFreeDelivery} onChange={(e) => setSettingFreeDelivery(Number(e.target.value))} placeholder="Bepul yetkazish ($)" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
              </div>
              <button
                type="button"
                onClick={async () => {
                  await apiFetch('/api/admin/marketing', {
                    method: 'POST',
                    body: JSON.stringify({
                      entity: 'settings',
                      payload: {
                        cardNumber: settingCardNumber,
                        cardHolder: settingCardHolder,
                        freeDeliveryLimit: settingFreeDelivery,
                      },
                    }),
                  });
                  notify(lang === 'ru' ? '✅ Настройки сохранены' : '✅ Sozlamalar saqlandi');
                }}
                className="rounded-xl bg-[#b89550] px-4 py-2 text-xs font-semibold text-black"
              >
                {lang === 'ru' ? 'Сохранить настройки' : 'Sozlamalarni saqlash'}
              </button>
            </div>

            {/* Quick Category Create */}
            <div className="space-y-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#b89550]">
                {lang === 'ru' ? 'Добавить категорию' : 'Yangi kategoriya qo‘shish'}
              </h3>
              <div className="flex flex-wrap gap-2">
                <input value={newCatUz} onChange={(e) => setNewCatUz(e.target.value)} placeholder="Nomi (UZ)" className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
                <input value={newCatRu} onChange={(e) => setNewCatRu(e.target.value)} placeholder="Название (RU)" className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
                <button
                  type="button"
                  onClick={async () => {
                    if (!newCatUz.trim()) return;
                    await apiFetch('/api/categories', {
                      method: 'POST',
                      body: JSON.stringify({
                        slug: newCatUz.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now(),
                        name: { uz: newCatUz, ru: newCatRu || newCatUz, en: newCatUz },
                        description: { uz: '', ru: '', en: '' },
                      }),
                    });
                    setNewCatUz('');
                    setNewCatRu('');
                    notify(lang === 'ru' ? '✅ Категория добавлена' : '✅ Kategoriya qo‘shildi');
                    loadAll();
                  }}
                  className="rounded-xl bg-[#b89550] px-4 py-2 text-xs font-semibold text-black"
                >
                  +
                </button>
              </div>
            </div>
          </div>
        )}

        {/* RETURNS */}
        {tab === 'returns' && (
          <div className="space-y-3">
            {returns.map((r) => (
              <div key={r.id} className="flex items-center justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 text-xs">
                <div>
                  <p className="font-bold uppercase">{r.type} — {r.reason}</p>
                  <p className="text-[var(--text-muted)]">{r.comment}</p>
                </div>
                <select
                  value={r.status}
                  onChange={async (e) => {
                    await apiFetch('/api/returns', {
                      method: 'PATCH',
                      body: JSON.stringify({ requestId: r.id, status: e.target.value }),
                    });
                    notify('✅ Updated');
                    loadAll();
                  }}
                  className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2"
                >
                  {['pending', 'approved', 'rejected', 'completed', 'refunded'].map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        {/* ADMINS (SUPER ADMIN) */}
        {tab === 'admins' && (
          <div className="space-y-4">
            {currentAdmin?.role === 'SUPER_ADMIN' && (
              <div className="flex flex-wrap gap-2 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
                <input value={newAdminTgId} onChange={(e) => setNewAdminTgId(e.target.value)} placeholder="Telegram ID" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
                <input value={newAdminName} onChange={(e) => setNewAdminName(e.target.value)} placeholder="Admin Name" className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs" />
                <select value={newAdminRole} onChange={(e) => setNewAdminRole(e.target.value as AdminRole)} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs">
                  <option value="MANAGER">MANAGER</option>
                  <option value="PRODUCT_ADMIN">PRODUCT_ADMIN</option>
                  <option value="FINANCE_ADMIN">FINANCE_ADMIN</option>
                  <option value="MARKETING_ADMIN">MARKETING_ADMIN</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const res = await apiFetch<{ ok: boolean; error?: string }>('/api/admin/admins', {
                      method: 'POST',
                      body: JSON.stringify({
                        telegramId: Number(newAdminTgId),
                        name: newAdminName,
                        role: newAdminRole,
                      }),
                    });
                    if (res.ok) {
                      setNewAdminTgId('');
                      setNewAdminName('');
                      notify('✅ Admin added');
                      loadAll();
                    } else {
                      notify(res.error || 'Error');
                    }
                  }}
                  className="rounded-xl bg-[#b89550] px-4 py-2 text-xs font-semibold text-black"
                >
                  Add Admin
                </button>
              </div>
            )}

            <div className="space-y-2">
              {adminsList.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4 text-xs">
                  <div>
                    <p className="font-bold">{a.name} ({a.telegramId})</p>
                    <p className="text-[var(--text-muted)]">{a.role} • {a.status}</p>
                  </div>
                  {!a.isProtected && currentAdmin?.role === 'SUPER_ADMIN' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch('/api/admin/admins', {
                            method: 'PATCH',
                            body: JSON.stringify({
                              targetAdminId: a.id,
                              status: a.status === 'active' ? 'blocked' : 'active',
                            }),
                          });
                          loadAll();
                        }}
                        className="rounded-lg border border-[var(--border-color)] px-2.5 py-1"
                      >
                        {a.status === 'active' ? 'Block' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/admin/admins?id=${a.id}`, { method: 'DELETE' });
                          loadAll();
                        }}
                        className="rounded-lg bg-red-500/15 px-2.5 py-1 text-red-500"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* AUDIT LOG */}
        {tab === 'audit' && (
          <div className="space-y-2">
            {auditLogs.map((l) => (
              <div key={l.id} className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] p-3 text-xs">
                <div className="flex justify-between font-semibold">
                  <span>{l.action} ({l.entityType})</span>
                  <span className="text-[var(--text-muted)]">{formatDate(l.createdAt, lang)}</span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">{l.adminName} ({l.adminTelegramId})</p>
              </div>
            ))}
          </div>
        )}

        {/* AI ADMIN ANALYST */}
        {tab === 'ai' && (
          <div className="space-y-3 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
            <h2 className="text-sm font-semibold">AI Business Analyst</h2>
            <div className="flex gap-2">
              <input
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ask about sales, low stock, profit, marketing ideas..."
                className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-primary)] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch<{ ok: boolean; reply: string }>('/api/admin/ai-analyst', {
                    method: 'POST',
                    body: JSON.stringify({ prompt: aiPrompt || 'Analyze store performance', language: lang }),
                  });
                  if (res.ok) setAiReply(res.reply);
                }}
                className="rounded-xl bg-[#b89550] px-4 py-2 text-xs font-semibold text-black"
              >
                Analyze
              </button>
            </div>
            {aiReply && (
              <pre className="whitespace-pre-wrap rounded-xl bg-[var(--bg-secondary)] p-3 text-xs">
                {aiReply}
              </pre>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
