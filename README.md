# LUXURY FASHION — AI-Powered Fashion E-Commerce Platform & Telegram Mini App

Full-stack, multi-language (`UZ`, `RU`, `ENG`), Dark/Light themed luxury fashion e-commerce ecosystem built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **grammY Telegram Bot**, **OpenAI**, and **PostgreSQL / Supabase**.

## Architecture

- **Customer Telegram Mini App (`/`)**: Editorial storefront, Banner slider, Flash Sales, 14 Categories, Real-time Search & Multi-filter & Sorting, Product Details (multi-image, size/color stock, reviews, related products, restock alerts), Shopping Cart, Wishlist, Recently Viewed, Product Comparison (up to 3 items), Checkout (Telegram Contact, GPS Location, Click/Payme/Cash/Card, Promo Codes, Loyalty Points, Gift Cards), Order Tracking, QR Electronic Receipts + PDF download, Return & Exchange requests.
- **AI Fashion Studio**:
  - **AI Shopping Assistant**: Tool-calling over real store inventory (`product_search`, `stock_check`, `order_status`).
  - **AI Outfit Builder**: Generates complete style-matched looks from in-stock items within budget and adds the entire outfit to cart.
  - **AI Virtual Try-On**: Consent-gated photo upload, 24h retention & instant delete, disclaimer, real API integration (`VIRTUAL_TRYON_API_KEY`) with transparent studio fallback.
- **Admin Dashboard (`/admin`)**: Strictly authenticated via server-side Telegram WebApp `initData` HMAC-SHA256 verification. Initial Super Admin Telegram ID: `8682932384`. Role-based access control (`SUPER_ADMIN`, `MANAGER`, `PRODUCT_ADMIN`, `FINANCE_ADMIN`, `MARKETING_ADMIN`), Analytics & Charts, Product & Category CRUD, Inventory Management (Stock In/Out/Transfer/Valuation), Finance Manager (Income, COGS, Expenses, Net Profit), Delivery & Courier Management, Suppliers & Branches, Marketing (Promos, Flash Sales, Gift Cards, Opt-in Telegram Campaigns), Audit Log, AI Admin Analyst, and PDF/CSV/Excel (`.xlsx`) Report Exports.
- **Courier Dispatch (`/courier`)**: Dedicated delivery dashboard with GPS map navigation and live status updates.
- **Telegram Bot (`src/bot/index.ts`)**: 3-language persistent & inline menus, Mini App launch button, order/status notifications, contact sharing, and live AI Stylist chat.

---

## Setup & Running Locally

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure `.env`**
   Copy `.env.example` to `.env` and fill in your credentials:
   - `TELEGRAM_BOT_TOKEN` — Already configured in `.env`
   - `SUPER_ADMIN_TELEGRAM_ID=8682932384`
   - `NEXT_PUBLIC_APP_URL` — Your public HTTPS URL (use ngrok/Cloudflare Tunnel for local Telegram Mini App testing)
   - `DATABASE_URL` / `NEXT_PUBLIC_SUPABASE_URL` & `SUPABASE_SERVICE_ROLE_KEY` — Apply `supabase/migrations/20261227000001_initial_schema.sql`
   - `OPENAI_API_KEY` — For GPT-powered AI Shopping Assistant & Admin Analyst
   - `VIRTUAL_TRYON_API_KEY` — Optional Replicate/FASHN API key for live Virtual Try-On rendering
   - `CLICK_MERCHANT_ID`, `CLICK_SERVICE_ID`, `CLICK_SECRET_KEY`, `PAYME_MERCHANT_ID`, `PAYME_SECRET_KEY` — For Uzbekistan online payments

3. **Run the Web App & API**
   ```bash
   npm run dev
   ```

4. **Run the Telegram Bot (in a separate terminal)**
   ```bash
   npm run bot:dev
   ```

5. **Run Tests & Typecheck & Production Build**
   ```bash
   npm test
   npm run typecheck
   npm run build
   ```

---

## Telegram BotFather Mini App Setup (Yo‘riqnoma)

1. Open `@BotFather` in Telegram.
2. Send `/mybots` -> select your bot -> **Bot Settings** -> **Menu Button** -> **Configure Menu Button**.
3. Enter your deployed HTTPS URL (e.g., `https://your-domain.com`) and button title (`🛍 LUXURY FASHION`).
4. Optionally register a Mini App via `/newapp` pointing to the same HTTPS URL.
5. For production webhooks, set the webhook URL to `https://your-domain.com/api/telegram/webhook` with `x-telegram-bot-api-secret-token` matching `TELEGRAM_WEBHOOK_SECRET`.
