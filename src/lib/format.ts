import type { Language } from '@/types';

export function formatPrice(amount: number, currency = 'USD'): string {
  const num = Number(amount || 0);
  if (currency === 'USD') {
    return `$${num.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
  const rounded = Math.round(num);
  return `${rounded.toLocaleString('en-US').replace(/,/g, ' ')} ${currency}`;
}

export function formatDate(iso: string, lang: Language = 'uz'): string {
  const locale = lang === 'ru' ? 'ru-RU' : lang === 'en' ? 'en-US' : 'uz-UZ';
  try {
    return new Intl.DateTimeFormat(locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
