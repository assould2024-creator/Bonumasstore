import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { runShoppingAssistant } from '@/lib/ai-engine';
import { checkRateLimit, sanitizeText } from '@/lib/security';
import type { Language } from '@/types';

export async function POST(req: NextRequest) {
  const ip = req.headers.get('x-forwarded-for') || 'local';
  const rl = checkRateLimit(`ai:${ip}`, 30, 60000);
  if (!rl.allowed) {
    return NextResponse.json({ ok: false, error: 'Rate limit exceeded' }, { status: 429 });
  }

  const auth = resolveAuthContext(req);
  const { message, language } = (await req.json()) as { message: string; language?: Language };
  if (!message || !message.trim()) {
    return NextResponse.json({ ok: false, error: 'Message is required' }, { status: 400 });
  }

  const lang: Language = language || auth.user?.language || 'uz';
  const result = await runShoppingAssistant(auth.db, {
    userId: auth.user?.id,
    message: sanitizeText(message, 1000),
    language: lang,
  });

  return NextResponse.json({ ok: true, ...result });
}
