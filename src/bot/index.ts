import fs from 'fs';
import path from 'path';
import { Bot, InlineKeyboard, Keyboard } from 'grammy';

// Load .env locally if present; on Railway/cloud, env vars are injected directly
const envPath = path.join(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (!(k in process.env)) process.env[k] = v;
    }
  }
}
import { getOrCreateUser, readDb, writeDb } from '../lib/db';
import { runShoppingAssistant } from '../lib/ai-engine';
import { formatPrice } from '../lib/format';
import { createOrderTransaction } from '../lib/store-service';
import {
  getAdminRecipientIds,
  notifyOrderCreated,
  sendTelegramLocation,
  sendTelegramMessage,
} from '../lib/telegram-notify';
import type { Language, PaymentMethod } from '../types';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
if (!BOT_TOKEN) {
  console.error('❌ TELEGRAM_BOT_TOKEN is missing in .env');
  process.exit(1);
}

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://example.com';

const BOT_LABELS: Record<
  Language,
  {
    shop: string;
    orders: string;
    favorites: string;
    ai: string;
    language: string;
    contact: string;
    welcome: string;
    chooseLang: string;
    langUpdated: string;
    noOrders: string;
    noFavs: string;
    aiPrompt: string;
    contactText: string;
    sharePhoneBtn: string;
    phoneSaved: string;
  }
> = {
  uz: {
    shop: '🛍 Do‘kon',
    orders: '📦 Buyurtmalarim',
    favorites: '❤️ Sevimlilar',
    ai: '✨ AI Yordamchi',
    language: '🌐 Til',
    contact: '📞 Aloqa',
    welcome:
      '✨ <b>LUXURY FASHION</b> premium kiyim-kechak ekotizimiga xush kelibsiz!\n\nMini App orqali xarid qiling, AI Virtual Try-On va Outfit Builder xizmatlaridan foydalaning.',
    chooseLang: 'Tilni tanlang / Выберите язык / Choose language:',
    langUpdated: '✅ Til O‘zbek tiliga o‘zgartirildi.',
    noOrders: 'Sizda hali buyurtmalar mavjud emas.',
    noFavs: 'Sevimlilar ro‘yxatingiz bo‘sh.',
    aiPrompt: '✨ Menga istalgan savolingizni yozing (masalan: "500 000 so‘mgacha qora shim topib ber"):',
    contactText: '📞 Mijozlarni qo‘llab-quvvatlash: +998 95 099 89 55\n💬 Telegram: @mohirabonu_7\n📍 Toshkent, Amir Temur shoh ko‘chasi 108',
    sharePhoneBtn: '📱 Telefon raqamni ulashish',
    phoneSaved: '✅ Telefon raqamingiz saqlandi!',
  },
  ru: {
    shop: '🛍 Магазин',
    orders: '📦 Мои заказы',
    favorites: '❤️ Избранное',
    ai: '✨ ИИ Ассистент',
    language: '🌐 Язык',
    contact: '📞 Контакты',
    welcome:
      '✨ Добро пожаловать в <b>LUXURY FASHION</b>!\n\nОткройте Mini App для покупок, ИИ-стилиста, конструктора образов и виртуальной примерки.',
    chooseLang: 'Выберите язык / Tilni tanlang / Choose language:',
    langUpdated: '✅ Язык переключён на Русский.',
    noOrders: 'У вас пока нет заказов.',
    noFavs: 'Список избранного пуст.',
    aiPrompt: '✨ Напишите мне любой запрос (например: "подбери чёрные брюки до 500 000 сум"):',
    contactText: '📞 Поддержка клиентов: +998 95 099 89 55\n💬 Telegram: @mohirabonu_7\n📍 Ташкент, пр. Амира Темура 108',
    sharePhoneBtn: '📱 Поделиться номером',
    phoneSaved: '✅ Ваш номер телефона сохранён!',
  },
  en: {
    shop: '🛍 Shop',
    orders: '📦 My Orders',
    favorites: '❤️ Favorites',
    ai: '✨ AI Assistant',
    language: '🌐 Language',
    contact: '📞 Contact',
    welcome:
      '✨ Welcome to <b>LUXURY FASHION</b>!\n\nLaunch our Mini App to explore curated collections, AI Outfit Builder, and Virtual Try-On.',
    chooseLang: 'Choose language / Tilni tanlang / Выберите язык:',
    langUpdated: '✅ Language set to English.',
    noOrders: 'You have no orders yet.',
    noFavs: 'Your favorites list is empty.',
    aiPrompt: '✨ Ask me anything about our collection (e.g. "Find black trousers under 500,000 UZS"):',
    contactText: '📞 Client Concierge: +998 95 099 89 55\n💬 Telegram: @mohirabonu_7\n📍 108 Amir Temur Avenue, Tashkent',
    sharePhoneBtn: '📱 Share Phone Number',
    phoneSaved: '✅ Your phone number has been saved!',
  },
};

function buildMainMenu(lang: Language) {
  const L = BOT_LABELS[lang];
  return new Keyboard()
    .text(L.orders)
    .text(L.favorites)
    .row()
    .text(L.language)
    .text(L.contact)
    .resized();
}

export function createLuxuryBot() {
  const bot = new Bot(BOT_TOKEN!);

  bot.command('start', async (ctx) => {
    const from = ctx.from;
    if (!from) return;
    const db = readDb();
    const refPayload = ctx.match?.startsWith('ref_') ? ctx.match.slice(4) : undefined;
    const user = getOrCreateUser(db, {
      telegramId: from.id,
      firstName: from.first_name,
      lastName: from.last_name,
      username: from.username,
      referralCode: refPayload,
    });

    const L = BOT_LABELS[user.language];
    await ctx.reply(L.welcome, {
      parse_mode: 'HTML',
      reply_markup: buildMainMenu(user.language),
    });
  });

  bot.on('message:contact', async (ctx) => {
    const from = ctx.from;
    if (!from || !ctx.message.contact) return;
    const db = readDb();
    const user = getOrCreateUser(db, {
      telegramId: from.id,
      firstName: from.first_name,
      lastName: from.last_name,
      username: from.username,
    });
    user.phone = ctx.message.contact.phone_number;
    writeDb(db);

    for (const adminId of getAdminRecipientIds()) {
      await sendTelegramMessage(
        adminId,
        `📞 <b>Mijoz telefon raqamini yubordi</b>\n👤 ${user.firstName} (@${user.username || 'no_username'}, ID: <code>${user.telegramId}</code>)\n📱 Tel: <b>${user.phone}</b>`
      );
    }

    const checkout = db.botCheckouts[user.id];
    if (checkout && checkout.step === 'phone') {
      checkout.phone = user.phone;
      checkout.step = 'location';
      checkout.updatedAt = new Date().toISOString();
      writeDb(db);

      const locKb = new Keyboard()
        .requestLocation('📍 Lokatsiyani yuborish')
        .resized()
        .oneTime();
      await ctx.reply(
        '✅ Telefon raqamingiz saqlandi va adminga yuborildi!\n\nEndi pastdagi tugma orqali lokatsiyangizni yuboring:',
        { reply_markup: locKb }
      );
      return;
    }

    await ctx.reply(BOT_LABELS[user.language].phoneSaved, {
      reply_markup: buildMainMenu(user.language),
    });
  });

  bot.on('message:location', async (ctx) => {
    const from = ctx.from;
    if (!from || !ctx.message.location) return;
    const { latitude, longitude } = ctx.message.location;
    const db = readDb();
    const user = getOrCreateUser(db, {
      telegramId: from.id,
      firstName: from.first_name,
      lastName: from.last_name,
      username: from.username,
    });
    user.lastLatitude = latitude;
    user.lastLongitude = longitude;
    delete db.botCheckouts[user.id];
    writeDb(db);

    for (const adminId of getAdminRecipientIds()) {
      await sendTelegramMessage(
        adminId,
        `📍 <b>Mijoz lokatsiyasini yubordi</b>\n👤 ${user.firstName} (@${user.username || 'no_username'}, ID: <code>${user.telegramId}</code>)${user.phone ? `\n📱 Tel: <b>${user.phone}</b>` : ''}\n🗺 <a href="https://maps.google.com/?q=${latitude},${longitude}">Google Maps</a>`
      );
      await sendTelegramLocation(adminId, latitude, longitude);
    }

    await ctx.reply(
      user.language === 'ru'
        ? '📍 Локация сохранена и отправлена администратору! Продолжите оплату в Mini App:'
        : user.language === 'en'
          ? '📍 Location saved and sent to admin! Continue payment in Mini App:'
          : '📍 Lokatsiyangiz saqlandi va adminga yuborildi! Endi to‘lovni Mini App’da yakunlang:',
      { reply_markup: buildMainMenu(user.language) }
    );

    if (APP_URL.startsWith('https://')) {
      await ctx.reply('👇', {
        reply_markup: new InlineKeyboard().webApp('💳 Mini App’da to‘lov qilish', `${APP_URL}?tab=cart&checkout=1`),
      });
    }
  });

  bot.callbackQuery(/^pay:(cash|click|payme|card)$/, async (ctx) => {
    const method = ctx.match[1] as PaymentMethod;
    const db = readDb();
    const user = getOrCreateUser(db, {
      telegramId: ctx.from.id,
      firstName: ctx.from.first_name,
    });
    const checkout = db.botCheckouts[user.id];
    await ctx.answerCallbackQuery();

    if (!checkout) {
      await ctx.reply('Savatchangizdan qayta buyurtma bering.', {
        reply_markup: buildMainMenu(user.language),
      });
      return;
    }

    checkout.paymentMethod = method;
    if (method === 'card') {
      checkout.step = 'card_receipt';
      writeDb(db);
      const cart = db.carts[user.id];
      const approxTotal = (cart?.items || []).reduce((sum, ci) => {
        const p = db.products.find((pr) => pr.id === ci.productId);
        return sum + (p?.price || 0) * ci.quantity;
      }, 0);
      await ctx.reply(
        `🏦 <b>Karta orqali to‘lov</b>\n\n` +
          `💳 Karta: <code>${db.settings.cardNumber}</code>\n` +
          `👤 Egasi: <b>${db.settings.cardHolder}</b>\n` +
          `💰 Summa: <b>${formatPrice(approxTotal)}</b>\n\n` +
          `🧾 To‘lov qilgandan so‘ng <b>chek rasmini</b> shu yerga yuboring:`,
        { parse_mode: 'HTML' }
      );
      return;
    }

    const res = createOrderTransaction(db, user, {
      customerName: `${user.firstName} ${user.lastName || ''}`.trim() || 'Telegram User',
      customerPhone: checkout.phone || user.phone || 'N/A',
      address: checkout.address || 'Tashkent',
      latitude: checkout.latitude,
      longitude: checkout.longitude,
      paymentMethod: method,
      promoCode: checkout.promoCode,
    });

    delete db.botCheckouts[user.id];
    writeDb(db);

    if (!res.ok) {
      await ctx.reply(`❌ Xatolik: ${res.error}`, {
        reply_markup: buildMainMenu(user.language),
      });
      return;
    }

    await notifyOrderCreated(res.order, user.language);
    await ctx.reply(
      `✅ Buyurtma <b>#${res.order.orderNumber}</b> muvaffaqiyatli rasmiylashtirildi!`,
      { parse_mode: 'HTML', reply_markup: buildMainMenu(user.language) }
    );
  });

  bot.on('message:photo', async (ctx) => {
    const from = ctx.from;
    if (!from || !ctx.message.photo?.length) return;
    const db = readDb();
    const user = getOrCreateUser(db, {
      telegramId: from.id,
      firstName: from.first_name,
    });
    const checkout = db.botCheckouts[user.id];
    if (!checkout || checkout.step !== 'card_receipt') return;

    const largest = ctx.message.photo[ctx.message.photo.length - 1];
    const file = await ctx.api.getFile(largest.file_id);
    let receiptDataUrl = `tg_file:${largest.file_id}`;
    if (file.file_path) {
      try {
        const fileRes = await fetch(
          `https://api.telegram.org/file/bot${BOT_TOKEN}/${file.file_path}`
        );
        const buf = Buffer.from(await fileRes.arrayBuffer());
        receiptDataUrl = `data:image/jpeg;base64,${buf.toString('base64')}`;
      } catch {
        // fallback to file_id
      }
    }

    const res = createOrderTransaction(db, user, {
      customerName: `${user.firstName} ${user.lastName || ''}`.trim() || 'Telegram User',
      customerPhone: checkout.phone || user.phone || 'N/A',
      address: checkout.address || 'Tashkent',
      latitude: checkout.latitude,
      longitude: checkout.longitude,
      paymentMethod: 'card',
      receiptImageUrl: receiptDataUrl,
      promoCode: checkout.promoCode,
    });

    delete db.botCheckouts[user.id];
    writeDb(db);

    if (!res.ok) {
      await ctx.reply(`❌ Xatolik: ${res.error}`, {
        reply_markup: buildMainMenu(user.language),
      });
      return;
    }

    await notifyOrderCreated(res.order, user.language);
    await ctx.reply(
      `✅ Chek qabul qilindi! Buyurtma <b>#${res.order.orderNumber}</b> adminga yuborildi.`,
      { parse_mode: 'HTML', reply_markup: buildMainMenu(user.language) }
    );
  });

  bot.callbackQuery(/^lang:(uz|ru|en)$/, async (ctx) => {
    const lang = ctx.match[1] as Language;
    const db = readDb();
    const user = getOrCreateUser(db, {
      telegramId: ctx.from.id,
      firstName: ctx.from.first_name,
    });
    user.language = lang;
    writeDb(db);
    await ctx.answerCallbackQuery();
    await ctx.reply(BOT_LABELS[lang].langUpdated, {
      reply_markup: buildMainMenu(lang),
    });
  });

  bot.on('message:text', async (ctx) => {
    const from = ctx.from;
    if (!from) return;
    const text = ctx.message.text.trim();
    const db = readDb();
    const user = getOrCreateUser(db, {
      telegramId: from.id,
      firstName: from.first_name,
      lastName: from.last_name,
      username: from.username,
    });
    const L = BOT_LABELS[user.language];

    if (text === L.language || text.includes('Til') || text.includes('Язык') || text.includes('Language')) {
      const kb = new InlineKeyboard()
        .text('🇺🇿 O‘zbekcha', 'lang:uz')
        .text('🇷🇺 Русский', 'lang:ru');
      await ctx.reply('Tilni tanlang / Выберите язык:', { reply_markup: kb });
      return;
    }

    if (text === L.shop) {
      if (APP_URL.startsWith('https://')) {
        await ctx.reply(L.welcome, {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard().webApp(L.shop, APP_URL),
        });
      } else {
        await ctx.reply(
          `🛍 ${L.shop}: ${APP_URL}\n⚠️ Telegram Mini App tugmasi uchun HTTPS manzil kerak (masalan, ngrok orqali).`
        );
      }
      return;
    }

    if (text === L.orders) {
      const orders = db.orders.filter((o) => o.userId === user.id).slice(0, 5);
      if (orders.length === 0) {
        await ctx.reply(L.noOrders);
      } else {
        const msg = orders
          .map(
            (o) =>
              `🧾 <b>#${o.orderNumber}</b> — ${o.status.toUpperCase()}\n💰 ${formatPrice(o.totalAmount)}`
          )
          .join('\n\n');
        await ctx.reply(msg, {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard().webApp(L.orders, `${APP_URL}?tab=orders`),
        });
      }
      return;
    }

    if (text === L.favorites) {
      const favIds = db.wishlists[user.id] || [];
      const favProducts = favIds
        .map((id) => db.products.find((p) => p.id === id))
        .filter(Boolean);
      if (favProducts.length === 0) {
        await ctx.reply(L.noFavs);
      } else {
        const msg = favProducts
          .slice(0, 5)
          .map((p) => `❤️ <b>${p!.name[user.language]}</b> — ${formatPrice(p!.price)}`)
          .join('\n');
        await ctx.reply(msg, {
          parse_mode: 'HTML',
          reply_markup: new InlineKeyboard().webApp(L.favorites, `${APP_URL}?tab=favorites`),
        });
      }
      return;
    }

    if (text === L.contact) {
      const kb = new Keyboard()
        .requestContact(L.sharePhoneBtn)
        .requestLocation(
          user.language === 'ru'
            ? '📍 Отправить локацию'
            : user.language === 'en'
              ? '📍 Share Location'
              : '📍 Lokatsiyani yuborish'
        )
        .row()
        .text(L.orders)
        .text(L.favorites)
        .resized();
      await ctx.reply(L.contactText, { reply_markup: kb });
      return;
    }

    if (text === L.ai) {
      await ctx.reply(L.aiPrompt);
      return;
    }

    // If user is in bot checkout step 'location' and typed address as text
    const activeCheckout = db.botCheckouts[user.id];
    if (activeCheckout && activeCheckout.step === 'location') {
      activeCheckout.address = text;
      activeCheckout.step = 'payment';
      activeCheckout.updatedAt = new Date().toISOString();
      writeDb(db);

      const payKb = new InlineKeyboard()
        .text('💵 Naqd pul', 'pay:cash')
        .text('💳 Click', 'pay:click')
        .row()
        .text('💳 Payme', 'pay:payme')
        .text('🏦 Bank kartasi', 'pay:card');
      await ctx.reply('3/3-qadam: To‘lov turini tanlang:', { reply_markup: payKb });
      return;
    }

    // Route any other text message to AI Shopping Assistant
    const ai = await runShoppingAssistant(db, {
      userId: user.id,
      message: text,
      language: user.language,
    });

    await ctx.reply(ai.reply);
    for (const prod of ai.products.slice(0, 3)) {
      const kb = APP_URL.startsWith('https://')
        ? new InlineKeyboard().webApp(
            `${prod.name[user.language]} — ${formatPrice(prod.price)}`,
            `${APP_URL}?product=${prod.id}`
          )
        : undefined;
      if (prod.images[0]) {
        await ctx.replyWithPhoto(prod.images[0], {
          caption: `<b>${prod.name[user.language]}</b>\n${prod.brand} • ${formatPrice(prod.price)}`,
          parse_mode: 'HTML',
          reply_markup: kb,
        });
      }
    }
  });

  bot.on('callback_query:data', async (ctx) => {
    await ctx.answerCallbackQuery();
  });

  bot.catch((err) => {
    console.error('Bot error:', err.message);
  });

  return bot;
}

if (require.main === module) {
  const bot = createLuxuryBot();
  console.log('🤖 LUXURY FASHION Telegram Bot starting (long polling)...');
  bot.start();

  // Abandoned Cart Reminder Worker (runs every 5 minutes)
  setInterval(async () => {
    try {
      const db = readDb();
      const delayMs = (db.settings.abandonedCartDelayMinutes || 120) * 60000;
      const maxReminders = db.settings.abandonedCartMaxReminders ?? 2;
      const now = Date.now();
      let updated = false;

      for (const [userId, cart] of Object.entries(db.carts)) {
        if (!cart.items || cart.items.length === 0) continue;
        if (now - new Date(cart.updatedAt).getTime() < delayMs) continue;
        const user = db.users.find((u) => u.id === userId);
        if (
          !user ||
          !user.abandonedCartOptIn ||
          user.telegramId <= 0 ||
          user.abandonedCartRemindersSent >= maxReminders
        ) {
          continue;
        }
        const msg =
          user.language === 'ru'
            ? `🛒 В вашей корзине остались товары (${cart.items.length} поз.). Завершите заказ в Mini App!`
            : `🛒 Savatchangizda mahsulotlar (${cart.items.length} ta) qolib ketdi. Buyurtmani yakunlashni unutmang!`;
        const sent = await sendTelegramMessage(user.telegramId, msg, {
          webAppUrl: APP_URL.startsWith('https://') ? `${APP_URL}?tab=cart` : undefined,
          buttonText: user.language === 'ru' ? '🛒 Открыть корзину' : '🛒 Savatchani ochish',
        });
        if (sent.ok) {
          user.abandonedCartRemindersSent += 1;
          cart.updatedAt = new Date().toISOString();
          updated = true;
        }
      }
      if (updated) writeDb(db);
    } catch {
      // ignore interval errors
    }
  }, 5 * 60 * 1000);
}
