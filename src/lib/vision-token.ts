import { createHmac, timingSafeEqual } from "node:crypto";

// Short-lived tokens that let a signed-in authority view CCTV feeds.
//
// Format: base64url(JSON payload) + "." + base64url(HMAC-SHA256(payload))
// The vision service (Python) verifies the same format with the same shared
// secret — see vision-service/auth.py. Keep the two in sync.

export interface VisionTokenPayload {
  sub: string; // Supabase user id
  exp: number; // expiry, seconds since epoch
}

export const VISION_TOKEN_TTL_SECONDS = 10 * 60;

function b64url(buf: Buffer | string) {
  return Buffer.from(buf).toString("base64url");
}

function sign(data: string, secret: string) {
  return createHmac("sha256", secret).update(data).digest();
}

export function signVisionToken(
  sub: string,
  secret: string,
  now = Math.floor(Date.now() / 1000),
  ttl = VISION_TOKEN_TTL_SECONDS
): { token: string; expiresAt: number } {
  if (!secret || secret.length < 32) throw new Error("VISION_SHARED_SECRET must be at least 32 characters");
  const payload: VisionTokenPayload = { sub, exp: now + ttl };
  const body = b64url(JSON.stringify(payload));
  return { token: `${body}.${b64url(sign(body, secret))}`, expiresAt: payload.exp };
}

export function verifyVisionToken(
  token: string,
  secret: string,
  now = Math.floor(Date.now() / 1000)
): VisionTokenPayload | null {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body, secret);
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as VisionTokenPayload;
    if (typeof payload.sub !== "string" || typeof payload.exp !== "number") return null;
    return payload.exp > now ? payload : null;
  } catch {
    return null;
  }
}
