'use client';

import { useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import type { Language, Product } from '@/types';
import type { EnrichedProduct } from './ProductCard';
import { apiFetch } from '@/lib/client-api';
import { formatPrice } from '@/lib/format';
import { getDictionary, tText } from '@/lib/i18n';

interface Props {
  lang: Language;
  products: EnrichedProduct[];
  initialSubTab?: 'assistant' | 'outfit' | 'tryon';
  initialProduct?: EnrichedProduct | null;
  initialPrompt?: string;
  onOpenProduct: (product: EnrichedProduct) => void;
  onAddToCart: (productId: string, variantId: string) => Promise<void>;
  onNotify: (msg: string) => void;
}

export function AiStudioView({
  lang,
  onOpenProduct,
  onAddToCart,
  onNotify,
}: Props) {
  const dict = getDictionary(lang);

  // Outfit Builder state (100% free local catalog)
  const [outfitStyle, setOutfitStyle] = useState<Product['style']>('Minimalist');
  const [outfitBudget, setOutfitBudget] = useState(200);
  const [outfitResult, setOutfitResult] = useState<{
    items: EnrichedProduct[];
    totalPrice: number;
    explanation: string;
  } | null>(null);
  const [outfitLoading, setOutfitLoading] = useState(false);

  const generateOutfit = async () => {
    setOutfitLoading(true);
    try {
      const res = await apiFetch<{
        ok: boolean;
        items: EnrichedProduct[];
        totalPrice: number;
        explanation: string;
      }>('/api/ai/outfit-builder', {
        method: 'POST',
        body: JSON.stringify({ style: outfitStyle, budget: outfitBudget, language: lang }),
      });
      if (res.ok) setOutfitResult(res);
    } finally {
      setOutfitLoading(false);
    }
  };

  const addEntireOutfitToCart = async () => {
    if (!outfitResult) return;
    for (const item of outfitResult.items) {
      const v = item.variants.find((vr) => vr.stock > 0) || item.variants[0];
      if (v) await onAddToCart(item.id, v.id);
    }
    onNotify(dict.product.addedToCart);
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="space-y-4 rounded-2xl border border-[var(--border-color)] bg-[var(--bg-card)] p-4">
        <div>
          <h2 className="text-base font-semibold">{dict.ai.outfitTitle}</h2>
          <p className="text-xs text-[var(--text-muted)]">{dict.ai.outfitSubtitle}</p>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-medium text-[var(--text-muted)]">{dict.ai.selectStyle}</label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {(['Casual', 'Classic', 'Sport', 'Streetwear', 'Business', 'Minimalist'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOutfitStyle(st)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-medium ${
                      outfitStyle === st
                        ? 'border-[#b89550] bg-[#b89550] text-black'
                        : 'border-[var(--border-color)]'
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-[var(--text-muted)]">
              {dict.ai.budget}: <span className="font-semibold text-[var(--text-primary)]">{formatPrice(outfitBudget)}</span>
            </label>
            <input
              type="range"
              min={50}
              max={500}
              step={10}
              value={outfitBudget}
              onChange={(e) => setOutfitBudget(Number(e.target.value))}
              className="mt-2 w-full accent-[#b89550]"
            />
          </div>

          <button
            type="button"
            onClick={generateOutfit}
            disabled={outfitLoading}
            className="w-full rounded-xl bg-[var(--accent)] py-3 text-xs font-semibold text-[var(--bg-primary)]"
          >
            {outfitLoading ? '...' : dict.ai.generateOutfit}
          </button>
        </div>

        {outfitResult && (
          <div className="space-y-3 border-t border-[var(--border-color)] pt-3">
            <p className="text-xs text-[var(--text-muted)]">{outfitResult.explanation}</p>
            <div className="grid grid-cols-2 gap-2.5">
              {outfitResult.items.map((item) => (
                <div
                  key={item.id}
                  onClick={() => onOpenProduct(item)}
                  className="cursor-pointer rounded-xl border border-[var(--border-color)] p-2"
                >
                  <img
                    src={item.images[0]}
                    alt={tText(item.name, lang)}
                    className="aspect-[3/4] w-full rounded-lg object-cover"
                  />
                  <p className="mt-1.5 truncate text-xs font-medium">{tText(item.name, lang)}</p>
                  <p className="text-xs font-semibold text-[#b89550]">
                    {formatPrice(item.effective?.price ?? item.price)}
                  </p>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={addEntireOutfitToCart}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#b89550] py-3 text-xs font-semibold text-black"
            >
              <ShoppingBag className="h-4 w-4" />
              {dict.ai.addAllToCart} ({formatPrice(outfitResult.totalPrice)})
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

