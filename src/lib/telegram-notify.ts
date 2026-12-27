import type { Language, Order } from '@/types';
import { formatPrice } from './format';
import { SUPER_ADMIN_TELEGRAM_ID } from './telegram-auth';
import { readDb } from './db';

export function getAdminRecipientIds(): number[] {
  const db = readDb();
  const ids = new Set<number>([SUPER_ADMIN_TELEGRAM_ID]);
  for (const adm of db.admins) {
    if (adm.status === 'active' && adm.telegramId > 0) {
      ids.add(adm.telegramId);
    }
  }
  return Array.from(ids);
}

export async function sendTelegramMessage(
  chatId: number | string,
  text: string,
  options?: { parseMode?: 'HTML' | 'Markdown'; webAppUrl?: string; buttonText?: string }
): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    return { ok: false, error: 'TELEGRAM_BOT_TOKEN not configured' };
  }

  const body: Record<string, unknown> = {
    chat_id: chatId,
    text,
    parse_mode: options?.parseMode || 'HTML',
  };

  if (options?.webAppUrl && options?.buttonText) {
    body.reply_markup = {
      inline_keyboard: [
        [{ text: options.buttonText, web_app: { url: options.webAppUrl } }],
      ],
    };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { ok: boolean; description?: string };
    return { ok: data.ok, error: data.description };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function sendTelegramLocation(
  chatId: number | string,
  latitude: number,
  longitude: number
): Promise<{ ok: boolean; error?: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return { ok: false, error: 'TELEGRAM_BOT_TOKEN not configured' };
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendLocation`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, latitude, longitude }),
    });
    const data = (await res.json()) as { ok: boolean; description?: string };
    return { ok: data.ok, error: data.description };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Network error' };
  }
}

export async function notifyOrderCreated(order: Order, lang: Language = 'uz'): Promise<void> {
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
  const customerMsg =
    lang === 'ru'
      ? `✅ <b>Заказ #${order.orderNumber} принят!</b>\nСумма: <b>${formatPrice(order.totalAmount)}</b>\nАдрес: ${order.address}\nСтатус: Новый`
      : lang === 'en'
        ? `✅ <b>Order #${order.orderNumber} confirmed!</b>\nTotal: <b>${formatPrice(order.totalAmount)}</b>\nAddress: ${order.address}\nStatus: New`
        : `✅ <b>Buyurtma #${order.orderNumber} qabul qilindi!</b>\nSumma: <b>${formatPrice(order.totalAmount)}</b>\nManzil: ${order.address}\nHolati: Yangi`;

  if (order.telegramId > 0) {
    await sendTelegramMessage(order.telegramId, customerMsg, {
      webAppUrl: appUrl.startsWith('https://') ? `${appUrl}?tab=orders` : undefined,
      buttonText: lang === 'ru' ? '📦 Отследить заказ' : lang === 'en' ? '📦 Track Order' : '📦 Buyurtmani kuzatish',
    });
  }

  const db = readDb();
  const itemsText = order.items
    .map((i) => {
      const prod = db.products.find((p) => p.id === i.productId);
      const variant = prod?.variants.find((v) => v.id === i.variantId);
      const leftText = variant
        ? variant.stock <= 0
          ? 'TUGADI (0)'
          : `qoldi: ${variant.stock} ta`
        : '';
      return `• ${i.productName} (${i.size}/${i.color}) x${i.quantity} — ${formatPrice(i.totalPrice)}${leftText ? ` [${leftText}]` : ''}`;
    })
    .join('\n');

  const mapLine =
    typeof order.latitude === 'number' && typeof order.longitude === 'number'
      ? `\n🗺 <a href="https://maps.google.com/?q=${order.latitude},${order.longitude}">Google Maps</a>`
      : '';

  const adminMsg =
    `💰 <b>SOTILDI! Yangi buyurtma #${order.orderNumber}</b>\n` +
    `👤 Mijoz: <b>${order.customerName}</b>\n` +
    `📞 Tel: <b>${order.customerPhone}</b>\n` +
    `📍 Manzil: ${order.address}${mapLine}\n` +
    `📦 Sotilgan mahsulotlar:\n${itemsText}\n` +
    `💳 To‘lov: ${order.paymentMethod.toUpperCase()} | Hisob-kitobga tushdi: <b>${formatPrice(order.totalAmount)}</b>`;

  const adminIds = getAdminRecipientIds();
  for (const adminChatId of adminIds) {
    await sendTelegramMessage(adminChatId, adminMsg, {
      webAppUrl: appUrl.startsWith('https://') ? `${appUrl}/admin` : undefined,
      buttonText: '⚡ Admin Panel',
    });

    if (typeof order.latitude === 'number' && typeof order.longitude === 'number') {
      await sendTelegramLocation(adminChatId, order.latitude, order.longitude);
    }

    if (order.receiptImageUrl && order.receiptImageUrl.startsWith('data:image/')) {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (token) {
        try {
          const [, metaAndData] = order.receiptImageUrl.split(',');
          const buf = Buffer.from(metaAndData || '', 'base64');
          const form = new FormData();
          form.append('chat_id', String(adminChatId));
          form.append('caption', `🧾 To‘lov cheki — Buyurtma #${order.orderNumber}`);
          form.append('photo', new Blob([buf], { type: 'image/jpeg' }), `receipt-${order.orderNumber}.jpg`);
          await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, {
            method: 'POST',
            body: form,
          });
        } catch {
          // Ignore photo upload error
        }
      }
    }
  }
}

export async function notifyOrderStatusChanged(order: Order, lang: Language = 'uz'): Promise<void> {
  if (order.telegramId <= 0) return;
  const msg =
    lang === 'ru'
      ? `📦 <b>Статус заказа #${order.orderNumber} обновлён:</b> ${order.status.toUpperCase()}`
      : lang === 'en'
        ? `📦 <b>Order #${order.orderNumber} status updated:</b> ${order.status.toUpperCase()}`
        : `📦 <b>Buyurtma #${order.orderNumber} holati yangilandi:</b> ${order.status.toUpperCase()}`;
  await sendTelegramMessage(order.telegramId, msg);
}
