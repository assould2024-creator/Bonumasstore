import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdmin, resolveAuthContext } from '@/lib/server-context';
import { writeDb } from '@/lib/db';
import { sanitizeText } from '@/lib/security';

const reviewSchema = z.object({
  productId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z.string().min(2).max(1000),
  photos: z.array(z.string()).max(4).optional(),
});

export async function GET(req: NextRequest) {
  const { db } = resolveAuthContext(req);
  const productId = req.nextUrl.searchParams.get('productId');
  const reviews = productId
    ? db.reviews.filter((r) => r.productId === productId && r.status === 'approved')
    : db.reviews;
  return NextResponse.json({ ok: true, reviews });
}

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: 'Session required' }, { status: 400 });
  }

  const parsed = reviewSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: parsed.error.flatten() }, { status: 400 });
  }

  const { productId, rating, comment, photos } = parsed.data;
  const product = auth.db.products.find((p) => p.id === productId);
  if (!product) {
    return NextResponse.json({ ok: false, error: 'Product not found' }, { status: 404 });
  }

  // Verified purchase check: user has a delivered order containing this product
  const verifiedOrder = auth.db.orders.find(
    (o) =>
      o.userId === auth.user!.id &&
      o.status === 'delivered' &&
      o.items.some((i) => i.productId === productId)
  );

  const review = {
    id: `rev-${Date.now()}`,
    productId,
    userId: auth.user.id,
    userName: `${auth.user.firstName} ${auth.user.lastName || ''}`.trim(),
    orderId: verifiedOrder?.id,
    rating,
    comment: sanitizeText(comment, 1000),
    photos: photos || [],
    isVerifiedPurchase: Boolean(verifiedOrder),
    status: 'approved' as const,
    createdAt: new Date().toISOString(),
  };

  auth.db.reviews.unshift(review);
  const approved = auth.db.reviews.filter((r) => r.productId === productId && r.status === 'approved');
  product.reviewsCount = approved.length;
  product.ratingAvg = Number(
    (approved.reduce((s, r) => s + r.rating, 0) / Math.max(1, approved.length)).toFixed(2)
  );
  writeDb(auth.db);

  return NextResponse.json({ ok: true, review }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const check = requireAdmin(req, 'reviews:moderate');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }
  const { reviewId, status } = (await req.json()) as {
    reviewId: string;
    status: 'approved' | 'rejected';
  };
  const rev = check.auth.db.reviews.find((r) => r.id === reviewId);
  if (!rev) return NextResponse.json({ ok: false, error: 'Review not found' }, { status: 404 });
  rev.status = status;
  writeDb(check.auth.db);
  return NextResponse.json({ ok: true, review: rev });
}
