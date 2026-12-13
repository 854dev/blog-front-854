import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

// Stateless admin session: the browser holds only `<expiry>.<signature>`, never a PH-CMS credential.
// The signing key includes ADMIN_PASSWORD, so changing the password signs everyone out.
export const SESSION_COOKIE = 'blog_admin_session';
export const SESSION_TTL_SECONDS = 12 * 60 * 60;

export type AdminConfig = { password: string; secret: string };

export function adminConfig(env: Record<string, string | undefined> = process.env): AdminConfig | null {
  const password = env.ADMIN_PASSWORD;
  const secret = env.ADMIN_SESSION_SECRET;
  if (!password || password.length < 12 || !secret || secret.length < 32) return null;
  return { password, secret };
}

function sign(config: AdminConfig, payload: string): string {
  return createHmac('sha256', `${config.secret}\0${config.password}`).update(`v1.${payload}`).digest('base64url');
}

function same(a: string, b: string): boolean {
  // Hash first so the comparison is constant-time regardless of input length.
  return timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
}

export function checkPassword(config: AdminConfig, input: string): boolean {
  return same(input, config.password);
}

export function createSession(config: AdminConfig, now = Date.now()): string {
  const expires = String(Math.floor(now / 1000) + SESSION_TTL_SECONDS);
  return `${expires}.${sign(config, expires)}`;
}

export function verifySession(config: AdminConfig, token: string | undefined, now = Date.now()): boolean {
  if (!token) return false;
  const [expires, signature, extra] = token.split('.');
  if (!expires || !signature || extra !== undefined || !/^\d{1,12}$/.test(expires)) return false;
  if (Number(expires) * 1000 <= now) return false;
  return same(signature, sign(config, expires));
}

// Global (not per-IP) throttle: client IP headers can be forged, and there is a single admin.
const failures: number[] = [];
const WINDOW_MS = 10 * 60 * 1000;
const MAX_FAILURES = 5;

export function loginLocked(now = Date.now()): boolean {
  while (failures.length && failures[0] <= now - WINDOW_MS) failures.shift();
  return failures.length >= MAX_FAILURES;
}

export function recordLoginFailure(now = Date.now()): void {
  failures.push(now);
}

export function resetLoginFailures(): void {
  failures.length = 0;
}
