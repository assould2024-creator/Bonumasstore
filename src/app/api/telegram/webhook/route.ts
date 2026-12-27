import { NextRequest, NextResponse } from 'next/server';
import { getOrCreateUser, readDb, writeDb } from '@/lib/db';
import { runShoppingAssistant } from '@/lib/ai-engine';
import { sendTelegramMessage } from '@/lib/telegram-notify';
import { formatPrice } from '@/lib/format';

export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  const headerSecret = req.headers.get('x-telegram-bot-api-secret-token');
  if (secret && headerSecret && headerSecret !== secret) {
    return NextResponse.json({ ok: false, error: 'Unauthorized webhook' }, { status: 401 });
  }

  const update = (await req.json()) as {
    message?: {
      chat: { id: number };
      from?: { id: number; first_name?: string; last_name?: string; username?: string };
      text?: string;
      contact?: { phone_number: string };
    };
    callback_query?: {
      id: string;
      from: { id: number };
      data?: string;
    };
  };

  const db = readDb();
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

  if (update.message?.from) {
    const from = update.message.from;
    const user = getOrCreateUser(db, {
      telegramId: from.id,
      firstName: from.first_name,
      lastName: from.last_name,
      username: from.username,
    });

    const text = update.message.text?.trim() || '';
    if (update.message.contact?.phone_number) {
      user.phone = update.message.contact.phone_number;
      writeDb(db);
      await sendTelegramMessage(from.id, '✅ Telefon raqamingiz saqlandi!');
      return NextResponse.json({ ok: true });
    }

    if (text === '/start' || text.startsWith('/start ')) {
      const welcome =
        user.language === 'ru'
          ? '✨ Добро пожаловать в <b>LUXURY FASHION</b>! Откройте наше Mini App или выберите раздел ниже.'
          : user.language === 'en'
            ? '✨ Welcome to <b>LUXURY FASHION</b>! Open our Mini App or choose an option below.'
            : '✨ <b>LUXURY FASHION</b> do‘koniga xush kelibsiz! Mini App orqali xarid qiling yoki AI stilist bilan suhbatlashing.';
      await sendTelegramMessage(from.id, welcome, {
        webAppUrl: appUrl,
        buttonText: '🛍 Open LUXURY FASHION',
      });
    } else if (text === '📦 My Orders' || text === '📦 Buyurtmalarim' || text === '📦 Мои заказы') {
      const orders = db.orders.filter((o) => o.userId === user.id).slice(0, 5);
      const reply =
        orders.length === 0
          ? 'Sizda hali buyurtmalar yo‘q.'
          : orders.map((o) => `#${o.orderNumber} — ${o.status.toUpperCase()} (${formatPrice(o.totalAmount)})`).join('\n');
      await sendTelegramMessage(from.id, reply);
    } else if (text.length > 1) {
      const ai = await runShoppingAssistant(db, {
        userId: user.id,
        message: text,
        language: user.language,
      });
      await sendTelegramMessage(from.id, ai.reply, {
        webAppUrl: appUrl,
        buttonText: '🛍 Do‘konni ochish',
      });
    }
  }

  return NextResponse.json({ ok: true });
}
