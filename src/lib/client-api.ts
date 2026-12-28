'use client';

export function getTelegramWebApp(): {
  initData?: string;
  initDataUnsafe?: { user?: { id: number; first_name?: string; last_name?: string; username?: string } };
  colorScheme?: 'light' | 'dark';
  ready?: () => void;
  expand?: () => void;
  close?: () => void;
  openLink?: (url: string) => void;
  requestContact?: (cb: (ok: boolean) => void) => void;
  HapticFeedback?: { impactOccurred: (style: 'light' | 'medium' | 'heavy') => void };
} | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { Telegram?: { WebApp?: ReturnType<typeof getTelegramWebApp> } };
  return w.Telegram?.WebApp || null;
}

function getGuestSessionId(): string {
  if (typeof window === 'undefined') return '100001';
  const key = 'luxury_fashion_guest_id';
  let id = window.localStorage.getItem(key);
  if (!id || !/^\d{6,12}$/.test(id)) {
    id = String(Math.floor(10000000 + Math.random() * 89999999));
    window.localStorage.setItem(key, id);
  }
  return id;
}

export async function apiFetch<T = unknown>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const tg = getTelegramWebApp();
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (tg?.initData) {
    headers.set('x-telegram-init-data', tg.initData);
  } else {
    headers.set('x-guest-session-id', getGuestSessionId());
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    return {
      ok: false,
      error: text ? text.slice(0, 140) : `HTTP ${res.status}`,
    } as T;
  }
}
