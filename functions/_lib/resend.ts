const EMAIL_REGEX = /^[^\s@<>()[\]\\,;:\s@"]+(\.[^\s@<>()[\]\\,;:\s@"]+)*@[^\s@<>()[\]\\,;:\s@"]+\.[a-zA-Z]{2,}$/;

export const OTP_TTL_SECONDS = 600; // 10 minutes
export const RESEND_COOLDOWN_SECONDS = 60; // 1 minute between sends
export const MAX_VERIFY_ATTEMPTS = 5;

export interface StoredOtpRecord {
  salt: string;
  hash: string;
  attempts: number;
  createdAt: number;
  cooldownUntil: number;
  expiresAt: number;
}

export interface SessionPayload {
  sub: string;
  iat: number;
  exp: number;
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 254) return null;
  if (/[\r\n]/.test(trimmed)) return null;
  if (!EMAIL_REGEX.test(trimmed)) return null;
  return trimmed;
}

export function sanitizeAppName(raw: unknown, fallback = 'Acme Auth'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[\r\n\t<>]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return fallback;
  return cleaned.slice(0, 60);
}

export function generateSixDigitCode(): string {
  // Rejection sampling prevents modulo bias across 000000..999999
  const maxUnbiased = Math.floor(0xffffffff / 1_000_000) * 1_000_000;
  const buf = new Uint32Array(1);
  while (true) {
    crypto.getRandomValues(buf);
    if (buf[0] < maxUnbiased) {
      return String(buf[0] % 1_000_000).padStart(6, '0');
    }
  }
}

export function generateSaltHex(bytes = 16): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return bytesToHex(arr);
}

function bytesToHex(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array | null {
  if (hex.length % 2 !== 0) return null;
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    const parsed = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    if (Number.isNaN(parsed)) return null;
    out[i] = parsed;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array | null {
  try {
    const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

async function hmacSha256(secret: string, message: string): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(message));
  return new Uint8Array(sig);
}

export async function hashOtpCode(secret: string, salt: string, email: string, code: string): Promise<string> {
  const digest = await hmacSha256(secret, `otp:${salt}:${email}:${code}`);
  return bytesToHex(digest);
}

export function constantTimeEqualHex(aHex: string, bHex: string): boolean {
  const a = hexToBytes(aHex);
  const b = hexToBytes(bHex);
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function signSessionToken(secret: string, email: string, ttlSeconds = 86400): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: email,
    iat: now,
    exp: now + ttlSeconds,
  };
  const encodedPayload = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sigBytes = await hmacSha256(secret, `session:${encodedPayload}`);
  return `${encodedPayload}.${toBase64Url(sigBytes)}`;
}

export async function verifySessionToken(secret: string, token: string): Promise<SessionPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  const expectedSig = await hmacSha256(secret, `session:${encodedPayload}`);
  const actualSig = fromBase64Url(encodedSig);
  if (!actualSig || actualSig.length !== expectedSig.length) return null;

  let diff = 0;
  for (let i = 0; i < expectedSig.length; i++) {
    diff |= expectedSig[i] ^ actualSig[i];
  }
  if (diff !== 0) return null;

  const payloadBytes = fromBase64Url(encodedPayload);
  if (!payloadBytes) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as SessionPayload;
    if (typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp <= Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function jsonResponse(body: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
    }
