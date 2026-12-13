import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ACCESS_COOKIE, REFRESH_COOKIE, ACCESS_TTL, REFRESH_TTL, AuthError, inspectAccess, resolveAdminSession, type Tokens } from '../../lib/admin-session';

const inspect = cache(inspectAccess);
const resolve = cache(resolveAdminSession);
export async function storeTokens(pair: Tokens): Promise<void> {
  const jar = await cookies();
  const options = { httpOnly: true, sameSite: 'strict' as const, secure: process.env.NODE_ENV === 'production', path: '/admin' };
  jar.set(ACCESS_COOKIE, pair.accessToken, { ...options, maxAge: ACCESS_TTL });
  jar.set(REFRESH_COOKIE, pair.refreshToken, { ...options, maxAge: REFRESH_TTL });
}
export async function clearTokens(): Promise<void> {
  const jar = await cookies();
  for (const name of [ACCESS_COOKIE, REFRESH_COOKIE, 'blog_admin_session']) jar.delete({ name, path: '/admin' });
}
export async function isAdmin(): Promise<boolean> {
  const access = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!access) return false;
  try { await inspect(access); return true; } catch { return false; }
}
// Only actions/route handlers pass writable=true. Server components cannot set cookies.
export async function adminAccess(writable = false, redirectOnFailure = true): Promise<string> {
  const jar = await cookies();
  const access = jar.get(ACCESS_COOKIE)?.value;
  const refresh = jar.get(REFRESH_COOKIE)?.value;
  try {
    const result = await (writable ? resolveAdminSession : resolve)(access, refresh, writable);
    if (result.tokens) await storeTokens(result.tokens);
    return result.accessToken;
  } catch (error) {
    if (!(error instanceof AuthError)) throw error;
    if (error.status === 401 && refresh && !writable && redirectOnFailure) redirect('/admin/refresh');
    if (error.status !== 401 && error.status !== 403) throw error;
    if (writable) await clearTokens();
    if (!redirectOnFailure) throw new AuthError(401);
    redirect('/admin/login');
  }
}

export async function requireAdmin(writable = false): Promise<void> { await adminAccess(writable); }
