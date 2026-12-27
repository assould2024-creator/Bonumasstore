'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Bell, CheckCircle2, Heart, Minus, Plus, ShoppingBag, Star, X } from 'lucide-react';
import type { Language, Review } from '@/types';
import type { EnrichedProduct } from './ProductCard';
import { apiFetch } from '@/lib/client-api';
import { formatPrice } from '@/lib/format';
import { getDictionary, tText } from '@/lib/i18n';

interface Props {
  product: EnrichedProduct;
  lang: Language;
  isWishlisted: boolean;
  getVariantQty: (variantId: string) => number;
  onClose: () => void;
  onAddToCart: (productId: string, variantId: string) => Promise<void>;
  onUpdateCartQty: (variantId: string, quantity: number) => Promise<void>;
  onToggleWishlist: (productId: string) => void;
  onAskAi: (product: EnrichedProduct) => void;
  onTryOn: (product: EnrichedProduct) => void;
  onSelectProduct: (product: EnrichedProduct) => void;
  onNotify: (msg: string) => void;
}

export function ProductDetailModal({
  product,
  lang,
  isWishlisted,
  getVariantQty,
  onClose,
  onAddToCart,
  onUpdateCartQty,
  onToggleWishlist,
  onAskAi,
  onTryOn,
  onSelectProduct,
  onNotify,
}: Props) {
  const dict = getDictionary(lang);
  const [activeImage, setActiveImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState(product.variants[0]?.color || '');
  const [selectedSize, setSelectedSize] = useState(product.variants[0]?.size || '');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<EnrichedProduct[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');

  useEffect(() => {
    setActiveImage(0);
    setSelectedColor(product.variants[0]?.color || '');
    setSelectedSize(product.variants[0]?.size || '');
    apiFetch<{ ok: boolean; reviews: Review[]; related: EnrichedProduct[] }>(
      `/api/products/${product.id}`
    ).then((res) => {
      if (res.ok) {
        setReviews(res.reviews || []);
        setRelated(res.related || []);
      }
    });
  }, [product]);

  const colors = Array.from(
    new Map(product.variants.map((v) => [v.color, v.colorHex])).entries()
  );
  const sizesForColor = product.variants.filter((v) => v.color === selectedColor);
  const activeVariant =
    product.variants.find((v) => v.color === selectedColor && v.size === selectedSize) ||
    sizesForColor[0] ||
    product.variants[0];

  const price = product.effective?.price ?? product.price;
  const oldPrice = product.effective?.oldPrice ?? product.oldPrice;

  const handleRestock = async () => {
    const res = await apiFetch<{ ok: boolean }>('/api/restock-alerts', {
      method: 'POST',
      body: JSON.stringify({ productId: product.id, variantId: activeVariant?.id }),
    });
    if (res.ok) onNotify(dict.product.restockSubscribed);
  };

  const handleReviewSubmit = async () => {
    if (!reviewText.trim()) return;
    const res = await apiFetch<{ ok: boolean; review: Review }>('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({ productId: product.id, rating: reviewRating, comment: reviewText }),
    });
    if (res.ok && res.review) {
      setReviews((prev) => [res.review, ...prev]);
      setReviewText('');
      onNotify('✅ Review submitted');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <motion.div
        initial={{ y: 40 }}
        animate={{ y: 0 }}
        className="relative max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-[var(--border-color)] bg-[var(--bg-primary)] sm:rounded-3xl"
      >
        <button
          type="button"
          onClick={onClose}
          className="fixed right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-md sm:absolute"
        >
          <X className="h-5 w-5" />
        </button>

        {/* HD Gallery */}
        <div className="relative aspect-[4/5] w-full bg-[var(--bg-secondary)] sm:aspect-[16/11]">
          <img
            src={product.images[activeImage] || product.images[0]}
            alt={tText(product.name, lang)}
            className="h-full w-full object-cover"
          />
          {product.images.length > 1 && (
            <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-2">
              {product.images.map((img, i) => (
                <button
                  key={img}
                  type="button"
                  onClick={() => setActiveImage(i)}
                  className={`h-2.5 rounded-full transition-all ${
                    i === activeImage ? 'w-7 bg-[#b89550]' : 'w-2.5 bg-white/60'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5 p-5">
          <div>
            <div className="flex items-center justify-between text-xs uppercase tracking-widest text-[var(--text-muted)]">
              <span>{product.brand} • {product.style}</span>
              <span className="flex items-center gap-1">
                <Star className="h-3.5 w-3.5 fill-[#b89550] text-[#b89550]" />
                {product.ratingAvg.toFixed(1)} ({reviews.length})
              </span>
            </div>
            <h2 className="font-editorial mt-1 text-2xl font-semibold">
              {tText(product.name, lang)}
            </h2>
            <div className="mt-2 flex items-baseline gap-3">
              <span className="text-xl font-bold">{formatPrice(price)}</span>
              {oldPrice && oldPrice > price && (
                <span className="text-sm text-[var(--text-muted)] line-through">
                  {formatPrice(oldPrice)}
                </span>
              )}
            </div>
          </div>

          <p className="text-sm leading-relaxed text-[var(--text-muted)]">
            {tText(product.description, lang)}
          </p>

          <div className="grid grid-cols-2 gap-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-secondary)] p-3 text-xs">
            <div>
              <span className="text-[var(--text-muted)]">{dict.product.material}:</span>
              <p className="mt-0.5 font-medium">{product.material}</p>
            </div>
            <div>
              <span className="text-[var(--text-muted)]">{dict.product.inStock}:</span>
              <p className="mt-0.5 font-medium">
                {activeVariant && activeVariant.stock > 0
                  ? `${activeVariant.stock} ${dict.product.leftInStock}`
                  : dict.product.outOfStock}
              </p>
            </div>
          </div>

          {/* Color Selector */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {dict.product.selectColor}: <span className="text-[var(--text-primary)]">{selectedColor}</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {colors.map(([color, hex]) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => {
                    setSelectedColor(color);
                    const firstSize = product.variants.find((v) => v.color === color)?.size;
                    if (firstSize) setSelectedSize(firstSize);
                  }}
                  className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                    selectedColor === color
                      ? 'border-[#b89550] bg-[#b89550]/15 font-semibold'
                      : 'border-[var(--border-color)]'
                  }`}
                >
                  <span className="h-3.5 w-3.5 rounded-full border border-white/30" style={{ backgroundColor: hex }} />
                  {color}
                </button>
              ))}
            </div>
          </div>

          {/* Size Selector */}
          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wider text-[var(--text-muted)]">
              {dict.product.selectSize}
            </p>
            <div className="flex flex-wrap gap-2">
              {sizesForColor.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedSize(v.size)}
                  className={`min-w-[48px] rounded-xl border px-3 py-2 text-xs font-medium transition ${
                    selectedSize === v.size
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--bg-primary)]'
                      : 'border-[var(--border-color)]'
                  } ${v.stock === 0 ? 'opacity-45' : ''}`}
                >
                  {v.size}
                </button>
              ))}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex gap-2.5">
            {activeVariant && activeVariant.stock > 0 ? (
              getVariantQty(activeVariant.id) > 0 ? (
                <div className="flex flex-1 items-center justify-between rounded-2xl border border-[#b89550] bg-[#b89550]/15 px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateCartQty(activeVariant.id, getVariantQty(activeVariant.id) - 1)
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm transition active:scale-90"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="text-base font-bold text-[#b89550]">
                    {getVariantQty(activeVariant.id)}
                  </span>
                  <button
                    type="button"
                    disabled={getVariantQty(activeVariant.id) >= activeVariant.stock}
                    onClick={() =>
                      onUpdateCartQty(activeVariant.id, getVariantQty(activeVariant.id) + 1)
                    }
                    className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#b89550] text-black shadow-sm transition active:scale-90 disabled:opacity-40"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onAddToCart(product.id, activeVariant.id)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-2xl bg-[var(--accent)] py-3.5 text-sm font-semibold text-[var(--bg-primary)] transition active:scale-95"
                >
                  <ShoppingBag className="h-4 w-4" />
                  {dict.product.addToCart}
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={handleRestock}
                className="flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[#b89550] py-3.5 text-sm font-semibold text-[#b89550]"
              >
                <Bell className="h-4 w-4" />
                {dict.product.notifyRestock}
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleWishlist(product.id)}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--border-color)]"
            >
              <Heart className={`h-5 w-5 ${isWishlisted ? 'fill-red-500 text-red-500' : ''}`} />
            </button>
          </div>

          {/* Reviews */}
          <div className="border-t border-[var(--border-color)] pt-4">
            <h3 className="text-sm font-semibold">{dict.product.reviews} ({reviews.length})</h3>
            <div className="mt-3 space-y-2.5">
              {reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-[var(--border-color)] p-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">{rev.userName}</span>
                    <span className="flex items-center gap-1 text-[#b89550]">
                      {'★'.repeat(rev.rating)}
                    </span>
                  </div>
                  {rev.isVerifiedPurchase && (
                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] text-emerald-500">
                      <CheckCircle2 className="h-3 w-3" /> {dict.product.verifiedPurchase}
                    </span>
                  )}
                  <p className="mt-1.5 text-[var(--text-muted)]">{rev.comment}</p>
                </div>
              ))}
            </div>

            <div className="mt-3 flex gap-2">
              <select
                value={reviewRating}
                onChange={(e) => setReviewRating(Number(e.target.value))}
                className="rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-2 text-xs"
              >
                {[5, 4, 3, 2, 1].map((n) => (
                  <option key={n} value={n}>{n} ★</option>
                ))}
              </select>
              <input
                value={reviewText}
                onChange={(e) => setReviewText(e.target.value)}
                placeholder={dict.product.writeReview}
                className="flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--bg-card)] px-3 py-2 text-xs"
              />
              <button
                type="button"
                onClick={handleReviewSubmit}
                className="rounded-xl bg-[var(--accent)] px-3 py-2 text-xs font-medium text-[var(--bg-primary)]"
              >
                OK
              </button>
            </div>
          </div>

          {/* Related Products */}
          {related.length > 0 && (
            <div className="border-t border-[var(--border-color)] pt-4">
              <h3 className="mb-3 text-sm font-semibold">{dict.product.relatedProducts}</h3>
              <div className="flex gap-3 overflow-x-auto pb-2 no-scrollbar">
                {related.map((rp) => (
                  <button
                    key={rp.id}
                    type="button"
                    onClick={() => onSelectProduct(rp)}
                    className="w-32 shrink-0 text-left"
                  >
                    <img
                      src={rp.images[0]}
                      alt={tText(rp.name, lang)}
                      className="aspect-[3/4] w-full rounded-xl object-cover"
                    />
                    <p className="mt-1 truncate text-xs font-medium">{tText(rp.name, lang)}</p>
                    <p className="text-xs text-[var(--text-muted)]">{formatPrice(rp.effective?.price ?? rp.price)}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
