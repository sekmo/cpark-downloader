import { createHmac, timingSafeEqual } from "node:crypto";

export const AUTH_COOKIE = "cpark_auth";
export const AUTH_TTL_SECONDS = 30 * 24 * 60 * 60;

function sign(expiresAt: number, secret: string): string {
  return createHmac("sha256", secret).update(String(expiresAt)).digest("base64url");
}

export function createToken(secret: string, now = Date.now()): string {
  const expiresAt = Math.floor(now / 1000) + AUTH_TTL_SECONDS;
  return `${expiresAt}.${sign(expiresAt, secret)}`;
}

export function verifyToken(token: string | undefined, secret: string, now = Date.now()): boolean {
  if (!token) return false;
  const dot = token.indexOf(".");
  if (dot === -1) return false;
  const expiresAtRaw = token.slice(0, dot);
  if (!/^\d+$/.test(expiresAtRaw)) return false;
  const expiresAt = Number(expiresAtRaw);
  if (expiresAt * 1000 <= now) return false;
  const expected = Buffer.from(sign(expiresAt, secret));
  const actual = Buffer.from(token.slice(dot + 1));
  if (expected.length !== actual.length) return false;
  return timingSafeEqual(expected, actual);
}

export function checkPassword(candidate: string, secret: string): boolean {
  const a = Buffer.from(candidate);
  const b = Buffer.from(secret);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
