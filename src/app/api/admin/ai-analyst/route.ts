import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server-context';
import { runAdminAnalyst } from '@/lib/ai-engine';
import type { Language } from '@/types';

export async function POST(req: NextRequest) {
  const check = requireAdmin(req, 'ai_analyst:use');
  if (!check.ok) {
    return NextResponse.json({ ok: false, error: check.message }, { status: check.status });
  }

  const { prompt, language } = (await req.json()) as { prompt: string; language?: Language };
  if (!prompt || !prompt.trim()) {
    return NextResponse.json({ ok: false, error: 'Prompt required' }, { status: 400 });
  }

  const result = await runAdminAnalyst(check.auth.db, prompt, language || 'uz');
  return NextResponse.json({ ok: true, ...result });
}
