import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { getEffectiveProductPrice, searchProducts } from '@/lib/store-service';

export async function GET(req: NextRequest) {
  const { db } = resolveAuthContext(req);
  const now = Date.now();

  const activeFlashSales = db.flashSales.filter(
    (fs) =>
      fs.isActive &&
      new Date(fs.startsAt).getTime() <= now &&
      new Date(fs.endsAt).getTime() >= now
  );

  const enrich = (list: typeof db.products) =>
    list.map((p) => ({
      ...p,
      effective: getEffectiveProductPrice(db, p),
    }));

  return NextResponse.json({
    ok: true,
    banners: db.banners.filter((b) => b.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    categories: db.categories.filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    flashSales: activeFlashSales,
    deliveryZones: db.deliveryZones.filter((z) => z.isActive),
    settings: db.settings,
    sections: {
      newCollection: enrich(searchProducts(db, { collection: 'new' }).slice(0, 8)),
      trending: enrich(searchProducts(db, { collection: 'trending' }).slice(0, 8)),
      bestSellers: enrich(searchProducts(db, { collection: 'best_sellers' }).slice(0, 8)),
      discounts: enrich(searchProducts(db, { collection: 'discounts' }).slice(0, 8)),
      recommended: enrich(searchProducts(db, { collection: 'recommended' }).slice(0, 8)),
    },
  });
}
