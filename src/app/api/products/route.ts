import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { resolveAuthContext, requireAdmin } from '@/lib/server-context';
import { getEffectiveProductPrice, searchProducts } from '@/lib/store-service';
import { logAdminAudit, writeDb } from '@/lib/db';
import type { Product } from '@/types';

const createProductSchema = z.object({
  sku: z.string().min(2),
  categoryId: z.string().min(1),
  brand: z.string().min(1),
  price: z.number().nonnegative(),
  oldPrice: z.number().nonnegative().optional(),
  costPrice: z.number().nonnegative().default(0),
  discountPercent: z.number().min(0).max(95).default(0),
  material: z.string().default(''),
  style: z.enum(['Casual', 'Classic', 'Sport', 'Streetwear', 'Business', 'Minimalist']).default('Minimalist'),
  isNewCollection: z.boolean().default(true),
  isTrending: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isRecommended: z.boolean().default(true),
  name: z.object({ uz: z.string().min(1), ru: z.string().min(1), en: z.string().min(1) }),
  description: z.object({ uz: z.string().default(''), ru: z.string().default(''), en: z.string().default('') }),
  images: z
    .array(
      z.string().refine(
        (val) => val.startsWith('http://') || val.startsWith('https://') || val.startsWith('data:image/'),
        'Image must be a valid URL or uploaded image'
      )
    )
    .min(1),
  variants: z
    .array(
      z.object({
        size: z.string().min(1),
        color: z.string().min(1),
        colorHex: z.string().default('#111111'),
        stock: z.number().int().nonnegative(),
        lowStockThreshold: z.number().int().nonnegative().default(3),
      })
    )
    .min(1),
});

export async function GET(req: NextRequest) {
  const { db } = resolveAuthContext(req);
  const sp = req.nextUrl.searchParams;

  const products = searchProducts(db, {
    q: sp.get('q') || undefined,
    categoryId: sp.get('categoryId') || undefined,
    brand: sp.get('brand') || undefined,
    size: sp.get('size') || undefined,
    color: sp.get('color') || undefined,
    minPrice: sp.get('minPrice') ? Number(sp.get('minPrice')) : undefined,
    maxPrice: sp.get('maxPrice') ? Number(sp.get('maxPrice')) : undefined,
    onlyDiscount: sp.get('onlyDiscount') === 'true',
    inStockOnly: sp.get('inStockOnly') === 'true',
    sort: (sp.get('sort') as 'newest' | 'cheapest' | 'expensive' | 'best_selling' | 'popular') || 'newest',
    collection: (sp.get('collection') as 'new' | 'trending' | 'best_sellers' | 'discounts' | 'recommended') || undefined,
  });

  const page = Math.max(1, Number(sp.get('page') || '1'));
  const limit = Math.min(100, Math.max(1, Number(sp.get('limit') || '24')));
  const start = (page - 1) * limit;
  const paged = products.slice(start, start + limit).map((p) => ({
    ...p,
    effective: getEffectiveProductPrice(db, p),
  }));

  return NextResponse.json({
    ok: true,
    total: products.length,
    page,
    limit,
    products: paged,
  });
}

export async function POST(req: NextRequest) {
  const check = requireAdmin(req, 'products:manage');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  try {
    const raw = await req.json();
    const parsed = createProductSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
    }

    const { db, admin } = check.auth;
    const data = parsed.data;
    const prodId = `prod-${Date.now()}`;
    const mainBranchId = db.branches[0]?.id || 'branch-tas-01';

    const product: Product = {
      id: prodId,
      sku: data.sku,
      slug: `${data.sku.toLowerCase()}-${Date.now()}`,
      categoryId: data.categoryId,
      brand: data.brand,
      price: data.price,
      oldPrice: data.oldPrice,
      costPrice: data.costPrice,
      discountPercent: data.discountPercent,
      material: data.material,
      style: data.style,
      isNewCollection: data.isNewCollection,
      isTrending: data.isTrending,
      isBestSeller: data.isBestSeller,
      isRecommended: data.isRecommended,
      isActive: true,
      ratingAvg: 5.0,
      reviewsCount: 0,
      salesCount: 0,
      viewsCount: 0,
      name: data.name,
      description: data.description,
      images: data.images,
      variants: data.variants.map((v, idx) => ({
        id: `var-${prodId}-${idx}`,
        productId: prodId,
        size: v.size,
        color: v.color,
        colorHex: v.colorHex,
        skuVariant: `${data.sku}-${v.size}-${v.color}`.toUpperCase().replace(/\s+/g, ''),
        stock: v.stock,
        lowStockThreshold: v.lowStockThreshold,
        branchId: mainBranchId,
      })),
      createdAt: new Date().toISOString(),
    };

    db.products.unshift(product);
    logAdminAudit(db, admin, 'CREATE_PRODUCT', 'product', product.id, { sku: product.sku, price: product.price });
    writeDb(db);

    return NextResponse.json({ ok: true, product }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Invalid request' },
      { status: 400 }
    );
  }
}
