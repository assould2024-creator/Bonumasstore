import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { buildAiOutfit, getEffectiveProductPrice } from '@/lib/store-service';
import type { Language, Product } from '@/types';

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  const { style, budget, language } = (await req.json()) as {
    style?: Product['style'];
    budget?: number;
    language?: Language;
  };

  const lang: Language = language || auth.user?.language || 'uz';
  const chosenStyle: Product['style'] = style || 'Minimalist';
  const maxBudget = typeof budget === 'number' && budget > 0 ? budget : 3000000;

  const outfit = buildAiOutfit(auth.db, chosenStyle, maxBudget, lang);
  return NextResponse.json({
    ok: true,
    ...outfit,
    items: outfit.items.map((p) => ({ ...p, effective: getEffectiveProductPrice(auth.db, p) })),
  });
}
