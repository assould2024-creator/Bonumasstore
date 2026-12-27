import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { writeDb } from '@/lib/db';

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user || auth.user.telegramId <= 0) {
    return NextResponse.json({ ok: false, error: 'Telegram session required' }, { status: 400 });
  }

  const cart = auth.db.carts[auth.user.id];
  if (!cart || cart.items.length === 0) {
    return NextResponse.json({ ok: false, error: 'Savatchangiz bo‘sh' }, { status: 400 });
  }

  const { promoCode } = (await req.json().catch(() => ({}))) as { promoCode?: string };
  const step = auth.user.phone ? 'location' : 'phone';

  auth.db.botCheckouts[auth.user.id] = {
    step,
    phone: auth.user.phone,
    promoCode,
    updatedAt: new Date().toISOString(),
  };
  writeDb(auth.db);

  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (token) {
    const lang = auth.user.language;
    const text =
      step === 'phone'
        ? lang === 'ru'
          ? '🛍 <b>Оформление заказа</b>\n\nШаг 1/3: Нажмите кнопку ниже, чтобы отправить ваш номер телефона:'
          : lang === 'en'
            ? '🛍 <b>Checkout</b>\n\nStep 1/3: Tap the button below to share your phone number:'
            : '🛍 <b>Buyurtmani rasmiylashtirish</b>\n\n1/3-qadam: Telefon raqamingizni yuborish uchun pastdagi tugmani bosing:'
        : lang === 'ru'
          ? '🛍 <b>Оформление заказа</b>\n\nШаг 2/3: Отправьте вашу локацию (или напишите адрес текстом):'
          : lang === 'en'
            ? '🛍 <b>Checkout</b>\n\nStep 2/3: Share your GPS location (or type your address):'
            : '🛍 <b>Buyurtmani rasmiylashtirish</b>\n\n2/3-qadam: Yetkazib berish lokatsiyasini yuboring (yoki manzilni yozing):';

    const replyMarkup =
      step === 'phone'
        ? {
            keyboard: [[{ text: '📱 Telefon raqamni ulashish', request_contact: true }]],
            resize_keyboard: true,
            one_time_keyboard: true,
          }
        : {
            keyboard: [[{ text: '📍 Lokatsiyani yuborish', request_location: true }]],
            resize_keyboard: true,
            one_time_keyboard: true,
          };

    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: auth.user.telegramId,
        text,
        parse_mode: 'HTML',
        reply_markup: replyMarkup,
      }),
    });
  }

  return NextResponse.json({ ok: true, step });
}
