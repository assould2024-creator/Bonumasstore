'use client';

import { motion } from 'framer-motion';
import { Heart, Scale, Star } from 'lucide-react';
import type { Language, Product } from '@/types';
import { formatPrice } from '@/lib/format';
import { tText } from '@/lib/i18n';

export interface EnrichedProduct extends Product {
  effective?: {
    price: number;
    oldPrice?: number;
    discountPercent: number;
    flashSaleActive: boolean;
  };
}

interface ProductCardProps {
  product: EnrichedProduct;
  lang: Language;
  isWishlisted: boolean;
  isCompared: boolean;
  onOpen: (product: EnrichedProduct) => void;
  onToggleWishlist: (productId: string) => void;
  onToggleCompare: (productId: string) => void;
}

export function ProductCard({
  product,
  lang,
  isWishlisted,
  isCompared,
  onOpen,
  onToggleWishlist,
  onToggleCompare,
}: ProductCardProps) {
  const price = product.effective?.price ?? product.price;
  const oldPrice = product.effective?.oldPrice ?? product.oldPrice;
  const discount = product.effective?.discountPercent ?? product.discountPercent;
  const totalStock = product.variants.reduce((s, v) => s + v.stock, 0);

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -3 }}
      transition={{ duration: 0.25 }}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] shadow-sm transition-shadow hover:shadow-xl"
    >
      <div
        onClick={() => onOpen(product)}
        className="relative aspect-[3/4] w-full cursor-pointer overflow-hidden bg-[var(--bg-secondary)]"
      >
        <img
          src={product.images[0]}
          alt={tText(product.name, lang)}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute left-2.5 top-2.5 flex flex-col gap-1.5">
          {discount > 0 && (
            <span className="rounded-full bg-[#b89550] px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-black">
              -{discount}%
            </span>
          )}
          {product.isNewCollection && (
            <span className="rounded-full bg-black/75 px-2.5 py-0.5 text-[10px] font-medium uppercase tracking-widest text-white backdrop-blur-sm">
              NEW
            </span>
          )}
          {totalStock === 0 ? (
            <span className="rounded-full bg-red-600/90 px-2.5 py-0.5 text-[10px] font-medium text-white">
              {lang === 'ru' ? 'Нет' : 'Tugagan'}
            </span>
          ) : (
            <span className="rounded-full bg-black/65 px-2.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
              {totalStock} ta
            </span>
          )}
        </div>

        <div className="absolute right-2.5 top-2.5 flex flex-col gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWishlist(product.id);
            }}
            aria-label="Wishlist"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:scale-110"
          >
            <Heart className={`h-4 w-4 ${isWishlisted ? 'fill-red-500 text-red-500' : ''}`} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(product.id);
            }}
            aria-label="Compare"
            className={`flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition hover:scale-110 ${
              isCompared ? 'bg-[#b89550] text-black' : 'bg-black/45 text-white'
            }`}
          >
            <Scale className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div onClick={() => onOpen(product)} className="flex flex-1 cursor-pointer flex-col justify-between p-3">
        <div>
          <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
            <span>{product.brand}</span>
            <span className="flex items-center gap-0.5">
              <Star className="h-3 w-3 fill-[#b89550] text-[#b89550]" />
              {product.ratingAvg.toFixed(1)}
            </span>
          </div>
          <h3 className="mt-1 line-clamp-2 text-sm font-medium leading-snug">
            {tText(product.name, lang)}
          </h3>
        </div>

        <div className="mt-2.5 flex items-baseline gap-2">
          <span className="text-sm font-semibold">{formatPrice(price)}</span>
          {oldPrice && oldPrice > price && (
            <span className="text-xs text-[var(--text-muted)] line-through">
              {formatPrice(oldPrice)}
            </span>
          )}
        </div>
      </div>
    </motion.div>
  );
}
