import { NextResponse } from 'next/server';
import { getStorageMode, readDb } from '@/lib/db';

export async function GET() {
  const db = readDb();
  return NextResponse.json({
    ok: true,
    service: 'luxury-fashion-api',
    storageMode: getStorageMode(),
    integrations: {
      telegramBotConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN),
      openaiConfigured: Boolean(process.env.OPENAI_API_KEY),
      virtualTryOnConfigured: Boolean(process.env.VIRTUAL_TRYON_API_KEY),
      clickConfigured: Boolean(process.env.CLICK_MERCHANT_ID && process.env.CLICK_SECRET_KEY),
      paymeConfigured: Boolean(process.env.PAYME_MERCHANT_ID && process.env.PAYME_SECRET_KEY),
      supabaseConfigured: Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
    },
    counts: {
      products: db.products.length,
      categories: db.categories.length,
      orders: db.orders.length,
    },
  });
}
