import crypto from 'crypto';

interface RateEntry {
  count: number;
  resetAt: number;
}

const rateStore = new Map<string, RateEntry>();

export function checkRateLimit(
  key: string,
  maxRequests = Number(process.env.RATE_LIMIT_MAX_REQUESTS || '120'),
  windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || '60000')
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = rateStore.get(key);

  if (!existing || now > existing.resetAt) {
    const entry: RateEntry = { count: 1, resetAt: now + windowMs };
    rateStore.set(key, entry);
    return { allowed: true, remaining: maxRequests - 1, resetAt: entry.resetAt };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
}

export function sanitizeText(input: string, maxLength = 2000): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/javascript:/gi, '')
    .trim()
    .slice(0, maxLength);
}

export function verifyClickSignature(params: {
  clickTransId: string;
  serviceId: string;
  secretKey: string;
  merchantTransId: string;
  merchantPrepareId?: string;
  amount: string;
  action: string;
  signTime: string;
  signString: string;
}): boolean {
  if (!params.secretKey) return false;
  const raw =
    params.clickTransId +
    params.serviceId +
    params.secretKey +
    params.merchantTransId +
    (params.merchantPrepareId || '') +
    params.amount +
    params.action +
    params.signTime;

  const expected = crypto.createHash('md5').update(raw).digest('hex');
  return expected === params.signString;
}

export function verifyPaymeBasicAuth(authHeader: string | null, secretKey: string): boolean {
  if (!authHeader || !secretKey) return false;
  if (!authHeader.startsWith('Basic ')) return false;
  const decoded = Buffer.from(authHeader.slice(6), 'base64').toString('utf8');
  const [, key] = decoded.split(':');
  return key === secretKey;
}

export function validateImageUpload(
  mimeType: string,
  byteLength: number,
  maxBytes = 5 * 1024 * 1024
): { valid: boolean; error?: string } {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowed.includes(mimeType)) {
    return { valid: false, error: 'Only JPEG, PNG, and WebP images are allowed.' };
  }
  if (byteLength > maxBytes) {
    return { valid: false, error: 'Image size exceeds 5MB limit.' };
  }
  return { valid: true };
}
