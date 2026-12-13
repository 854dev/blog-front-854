// No CMS credentials enter client components. CMS validates JWT signatures and current roles.
export const ACCESS_COOKIE = 'blog_admin_access';
export const REFRESH_COOKIE = 'blog_admin_refresh';
export const ACCESS_TTL = 900;
export const REFRESH_TTL = 604800;
export type Tokens = { accessToken: string; refreshToken: string };
export type AdminUser = { uid: string; role: string[]; status: string };
export class AuthError extends Error {
  readonly status: number;
  constructor(status: number) { super('CMS authentication failed'); this.status = status; }
}
export function cmsUrl(path: string): string {
  const base = process.env.PHCMS_API_BASE_URL;
  if (!base) throw new Error('PHCMS_API_BASE_URL is required');
  return `${base.replace(/\/$/, '')}/${path.replace(/^\//, '')}`;
}
export async function cmsFetch(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(cmsUrl(path), { ...init, cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(10_000) });
}
export function isAdminUser(user: unknown): user is AdminUser {
  const u = user as Partial<AdminUser> | null;
  return !!u && typeof u.uid === 'string' && u.status === 'active' && Array.isArray(u.role) && u.role.includes('admin');
}
export async function inspectAccess(access: string): Promise<AdminUser> {
  const response = await cmsFetch('auth/me', { headers: { authorization: `Bearer ${access}` } });
  if (!response.ok) throw new AuthError(response.status);
  const user: unknown = await response.json();
  if (!isAdminUser(user)) throw new AuthError(403);
  return user;
}
function tokenPair(value: unknown): Tokens {
  const t = value as Partial<Tokens> | null;
  if (!t || typeof t.accessToken !== 'string' || !t.accessToken || typeof t.refreshToken !== 'string' || !t.refreshToken) throw new AuthError(401);
  return { accessToken: t.accessToken, refreshToken: t.refreshToken };
}
export async function loginCms(email: string, password: string): Promise<Tokens> {
  const response = await cmsFetch('auth/admin/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email, password }) });
  if (!response.ok) throw new AuthError(response.status);
  const body = await response.json();
  if (!isAdminUser(body.user)) throw new AuthError(403);
  return tokenPair(body);
}
export async function refreshCms(refreshToken: string): Promise<Tokens> {
  const response = await cmsFetch('auth/refresh', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken }) });
  if (!response.ok) throw new AuthError(response.status);
  const pair = tokenPair(await response.json());
  await inspectAccess(pair.accessToken); // Refresh alone does not require the current admin role.
  return pair;
}
export async function resolveAdminSession(access: string | undefined, refresh: string | undefined, canRefresh: boolean): Promise<{ accessToken: string; tokens?: Tokens }> {
  if (access) {
    try { await inspectAccess(access); return { accessToken: access }; }
    catch (error) { if (!(error instanceof AuthError) || error.status !== 401) throw error; }
  }
  if (!canRefresh || !refresh) throw new AuthError(401);
  const tokens = await refreshCms(refresh); // Exactly one attempt; 403 never reaches here.
  return { accessToken: tokens.accessToken, tokens };
}
