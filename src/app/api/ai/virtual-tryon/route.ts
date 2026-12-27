import { NextRequest, NextResponse } from 'next/server';
import { resolveAuthContext } from '@/lib/server-context';
import { writeDb } from '@/lib/db';

export async function POST(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) {
    return NextResponse.json({ ok: false, error: 'Session required' }, { status: 400 });
  }

  const { productId, userImageBase64, consentGiven } = (await req.json()) as {
    productId: string;
    userImageBase64: string;
    consentGiven: boolean;
  };

  if (!consentGiven) {
    return NextResponse.json(
      { ok: false, error: 'Explicit user consent is required for Virtual Try-On.' },
      { status: 400 }
    );
  }
  if (!productId || !userImageBase64) {
    return NextResponse.json(
      { ok: false, error: 'Product ID and user photo are required.' },
      { status: 400 }
    );
  }

  const product = auth.db.products.find((p) => p.id === productId && p.isActive);
  if (!product) {
    return NextResponse.json({ ok: false, error: 'Product not found.' }, { status: 404 });
  }

  const tryOnApiKey = process.env.VIRTUAL_TRYON_API_KEY;
  const provider = tryOnApiKey ? (process.env.VIRTUAL_TRYON_PROVIDER || 'replicate') : 'fallback-studio';

  const recordId = `vto-${Date.now()}`;
  const expiresAt = new Date(Date.now() + 24 * 3600 * 1000).toISOString();

  // If external Virtual Try-On API is configured, call it; otherwise return transparent fallback mode
  let resultImageUrl: string | undefined;
  let fallbackMode = true;

  if (tryOnApiKey && process.env.VIRTUAL_TRYON_MODEL_URL) {
    try {
      const apiRes = await fetch(process.env.VIRTUAL_TRYON_MODEL_URL, {
        method: 'POST',
        headers: {
          Authorization: `Token ${tryOnApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          input: {
            human_img: userImageBase64,
            garm_img: product.images[0],
            garment_des: product.name.en,
          },
        }),
      });
      if (apiRes.ok) {
        const data = (await apiRes.json()) as { output?: string | string[] };
        resultImageUrl = Array.isArray(data.output) ? data.output[0] : data.output;
        if (resultImageUrl) fallbackMode = false;
      }
    } catch {
      fallbackMode = true;
    }
  }

  const record = {
    id: recordId,
    userId: auth.user.id,
    productId: product.id,
    consentGiven: true,
    userImageUrl: userImageBase64.slice(0, 120) + '...', // avoid bloating JSON store
    resultImageUrl: resultImageUrl || product.images[0],
    provider,
    status: 'completed' as const,
    expiresAt,
    createdAt: new Date().toISOString(),
  };

  auth.db.virtualTryOns.unshift(record);
  writeDb(auth.db);

  return NextResponse.json({
    ok: true,
    recordId: record.id,
    fallbackMode,
    provider,
    expiresAt,
    garmentImage: product.images[0],
    resultImageUrl: record.resultImageUrl,
    disclaimer:
      'AI-generated virtual try-on is an illustrative visual preview and does not guarantee exact fit, sizing, or fabric drape.',
  });
}

export async function DELETE(req: NextRequest) {
  const auth = resolveAuthContext(req);
  if (!auth.user) return NextResponse.json({ ok: false, error: 'Session required' }, { status: 400 });

  const id = req.nextUrl.searchParams.get('id');
  if (id) {
    const rec = auth.db.virtualTryOns.find((v) => v.id === id && v.userId === auth.user!.id);
    if (rec) {
      rec.status = 'deleted';
      rec.userImageUrl = '';
      rec.resultImageUrl = '';
      writeDb(auth.db);
    }
  }
  return NextResponse.json({ ok: true });
}
