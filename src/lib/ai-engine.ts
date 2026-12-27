import OpenAI from 'openai';
import type { Language, Product } from '@/types';
import type { StoreDatabase } from './seed-data';
import { getEffectiveProductPrice, searchProducts } from './store-service';
import { formatPrice } from './format';

export interface AiAssistantResponse {
  reply: string;
  products: Product[];
  provider: 'openai' | 'catalog-fallback';
  toolsUsed: string[];
}

export async function runShoppingAssistant(
  db: StoreDatabase,
  params: {
    userId?: string;
    message: string;
    language: Language;
  }
): Promise<AiAssistantResponse> {
  const { message, language, userId } = params;
  const toolsUsed: string[] = [];

  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey) {
    try {
      const openai = new OpenAI({ apiKey });
      const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

      const tools: OpenAI.Chat.Completions.ChatCompletionTool[] = [
        {
          type: 'function',
          function: {
            name: 'product_search',
            description: 'Search real products in the store catalog by keyword, color, maxPrice, or category',
            parameters: {
              type: 'object',
              properties: {
                query: { type: 'string' },
                color: { type: 'string' },
                maxPrice: { type: 'number' },
                onlyDiscount: { type: 'boolean' },
              },
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'stock_check',
            description: 'Check available sizes and stock for a specific product ID',
            parameters: {
              type: 'object',
              properties: { productId: { type: 'string' } },
              required: ['productId'],
            },
          },
        },
        {
          type: 'function',
          function: {
            name: 'order_status',
            description: 'Check recent orders for the current user',
            parameters: { type: 'object', properties: {} },
          },
        },
      ];

      const systemPrompt =
        `You are LUXURY FASHION AI Stylist & Shopping Consultant. Reply strictly in ${
          language === 'ru' ? 'Russian' : language === 'en' ? 'English' : 'Uzbek'
        }. ` +
        `ALWAYS use the provided tools to look up real products, prices, stock, and orders. NEVER invent products or prices. NEVER confirm an order without explicit user action in Checkout.`;

      const first = await openai.chat.completions.create({
        model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message },
        ],
        tools,
        tool_choice: 'auto',
      });

      const assistantMsg = first.choices[0]?.message;
      const matchedProducts: Product[] = [];

      if (assistantMsg?.tool_calls && assistantMsg.tool_calls.length > 0) {
        const followUpMessages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: message },
          assistantMsg,
        ];

        for (const call of assistantMsg.tool_calls) {
          toolsUsed.push(call.function.name);
          const args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
          let toolResult: unknown = {};

          if (call.function.name === 'product_search') {
            const found = searchProducts(db, {
              q: typeof args.query === 'string' ? args.query : undefined,
              color: typeof args.color === 'string' ? args.color : undefined,
              maxPrice: typeof args.maxPrice === 'number' ? args.maxPrice : undefined,
              onlyDiscount: Boolean(args.onlyDiscount),
              inStockOnly: true,
            }).slice(0, 4);
            matchedProducts.push(...found);
            toolResult = found.map((p) => ({
              id: p.id,
              name: p.name[language],
              brand: p.brand,
              price: getEffectiveProductPrice(db, p).price,
              sizes: p.variants.filter((v) => v.stock > 0).map((v) => v.size),
              colors: Array.from(new Set(p.variants.map((v) => v.color))),
            }));
          } else if (call.function.name === 'stock_check') {
            const prod = db.products.find((p) => p.id === args.productId);
            toolResult = prod
              ? prod.variants.map((v) => ({ size: v.size, color: v.color, stock: v.stock }))
              : { error: 'Product not found' };
          } else if (call.function.name === 'order_status') {
            const orders = userId ? db.orders.filter((o) => o.userId === userId).slice(0, 3) : [];
            toolResult = orders.map((o) => ({
              orderNumber: o.orderNumber,
              status: o.status,
              totalAmount: o.totalAmount,
            }));
          }

          followUpMessages.push({
            role: 'tool',
            tool_call_id: call.id,
            content: JSON.stringify(toolResult),
          });
        }

        const second = await openai.chat.completions.create({
          model,
          messages: followUpMessages,
        });

        return {
          reply: second.choices[0]?.message?.content || '',
          products: matchedProducts.slice(0, 4),
          provider: 'openai',
          toolsUsed,
        };
      }

      if (assistantMsg?.content) {
        return {
          reply: assistantMsg.content,
          products: [],
          provider: 'openai',
          toolsUsed,
        };
      }
    } catch {
      // Fall through to deterministic real-catalog engine if OpenAI fails or quota exceeded
    }
  }

  // Deterministic real-database fallback engine (never fabricates products)
  const lower = message.toLowerCase();
  toolsUsed.push('product_search');

  const budgetMatch = lower.match(/(\d[\d\s]{4,})/);
  const maxPrice = budgetMatch ? Number(budgetMatch[1].replace(/\s/g, '')) : undefined;
  const onlyDiscount =
    lower.includes('chegirma') || lower.includes('скид') || lower.includes('sale') || lower.includes('discount');

  if (lower.includes('buyurtma') || lower.includes('заказ') || lower.includes('order')) {
    toolsUsed.push('order_status');
    const orders = userId ? db.orders.filter((o) => o.userId === userId).slice(0, 3) : [];
    if (orders.length > 0) {
      const summary = orders.map((o) => `#${o.orderNumber} (${o.status})`).join(', ');
      return {
        reply:
          language === 'ru'
            ? `Ваши последние заказы: ${summary}.`
            : language === 'en'
              ? `Your recent orders: ${summary}.`
              : `Oxirgi buyurtmalaringiz: ${summary}.`,
        products: [],
        provider: 'catalog-fallback',
        toolsUsed,
      };
    }
  }

  const keywords = lower
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['uchun', 'bilan', 'kerak', 'для', 'подбери', 'find', 'with'].includes(w));

  let found = searchProducts(db, {
    q: keywords.find((k) => !/^\d+$/.test(k)),
    maxPrice,
    onlyDiscount,
    inStockOnly: true,
    sort: 'popular',
  }).slice(0, 4);

  if (found.length === 0) {
    found = searchProducts(db, { maxPrice, onlyDiscount, inStockOnly: true, sort: 'best_selling' }).slice(0, 4);
  }

  const reply =
    found.length > 0
      ? language === 'ru'
        ? `Вот реальные модели из нашего каталога в наличии (${found.length} шт.). Нажмите на карточку, чтобы выбрать размер или добавить в корзину:`
        : language === 'en'
          ? `Here are ${found.length} in-stock pieces from our catalog matching your request:`
          : `So‘rovingizga mos omborda mavjud ${found.length} ta kiyimni tanladim. O‘lcham tanlash yoki savatchaga qo‘shish uchun kartani bosing:`
      : language === 'ru'
        ? 'К сожалению, по вашему запросу ничего не найдено в наличии.'
        : language === 'en'
          ? 'No in-stock pieces matched your exact criteria.'
          : 'Afsuski, so‘rovingiz bo‘yicha omborda mos mahsulot topilmadi.';

  return {
    reply,
    products: found,
    provider: 'catalog-fallback',
    toolsUsed,
  };
}

export async function runAdminAnalyst(
  db: StoreDatabase,
  prompt: string,
  language: Language
): Promise<{ reply: string; provider: 'openai' | 'analytics-fallback' }> {
  const totalRevenue = db.orders
    .filter((o) => o.status !== 'cancelled')
    .reduce((sum, o) => sum + o.totalAmount, 0);
  const totalExpenses = db.expenses.reduce((sum, e) => sum + e.amount, 0);
  const lowStock = db.products.flatMap((p) =>
    p.variants
      .filter((v) => v.stock <= v.lowStockThreshold)
      .map((v) => `${p.name.en} (${v.size}/${v.color}: ${v.stock} left)`)
  );
  const bestSellers = [...db.products]
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 3)
    .map((p) => `${p.name.en} (${p.salesCount} sold)`);
  const slowMovers = [...db.products]
    .sort((a, b) => a.salesCount - b.salesCount)
    .slice(0, 3)
    .map((p) => `${p.name.en} (${p.salesCount} sold)`);

  const snapshot = {
    totalOrders: db.orders.length,
    totalRevenue: formatPrice(totalRevenue),
    totalExpenses: formatPrice(totalExpenses),
    netProfitEstimate: formatPrice(totalRevenue - totalExpenses),
    bestSellers,
    slowMovers,
    lowStockCount: lowStock.length,
    lowStockItems: lowStock.slice(0, 8),
  };

  const apiKey = process.env.OPENAI_API_KEY;
  if (apiKey) {
    try {
      const openai = new OpenAI({ apiKey });
      const res = await openai.chat.completions.create({
        model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content:
              `You are the Executive AI Business Analyst for LUXURY FASHION. Answer in ${
                language === 'ru' ? 'Russian' : language === 'en' ? 'English' : 'Uzbek'
              } strictly using this live database snapshot: ${JSON.stringify(snapshot)}. Never fabricate numbers or modify database records.`,
          },
          { role: 'user', content: prompt },
        ],
      });
      return {
        reply: res.choices[0]?.message?.content || '',
        provider: 'openai',
      };
    } catch {
      // Fallback below
    }
  }

  const reply =
    language === 'ru'
      ? `📊 Аналитика по базе:\n• Выручка: ${snapshot.totalRevenue}\n• Расходы: ${snapshot.totalExpenses}\n• Чистая прибыль: ${snapshot.netProfitEstimate}\n• Лидеры продаж: ${bestSellers.join(', ')}\n• Низкий остаток (${lowStock.length}): ${lowStock.slice(0, 4).join(', ') || 'нет'}`
      : language === 'en'
        ? `📊 Live Store Snapshot:\n• Revenue: ${snapshot.totalRevenue}\n• Expenses: ${snapshot.totalExpenses}\n• Net Profit: ${snapshot.netProfitEstimate}\n• Top Sellers: ${bestSellers.join(', ')}\n• Low Stock (${lowStock.length}): ${lowStock.slice(0, 4).join(', ') || 'None'}`
        : `📊 Real do‘kon tahlili:\n• Jami tushum: ${snapshot.totalRevenue}\n• Xarajatlar: ${snapshot.totalExpenses}\n• Sof foyda: ${snapshot.netProfitEstimate}\n• Eng ko‘p sotilganlar: ${bestSellers.join(', ')}\n• Kam qolganlar (${lowStock.length}): ${lowStock.slice(0, 4).join(', ') || 'yo‘q'}`;

  return { reply, provider: 'analytics-fallback' };
}
