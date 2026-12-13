import { cookies } from 'next/headers';
import { AuthError, REFRESH_COOKIE, refreshCms } from '../../../../../lib/admin-session';
import { sameOrigin } from '../../../../../lib/admin-upload';
import { clearTokens, storeTokens } from '../../../auth';
export async function POST(request: Request): Promise<Response> {
  const json = (status: number) => Response.json({ ok: status === 200 }, { status, headers: { 'cache-control': 'no-store' } });
  if (!sameOrigin(request)) return json(403);
  const refresh = (await cookies()).get(REFRESH_COOKIE)?.value;
  if (!refresh) { await clearTokens(); return json(401); }
  try { await storeTokens(await refreshCms(refresh)); return json(200); }
  catch (error) {
    if (error instanceof AuthError && [401, 403].includes(error.status)) {
      await clearTokens();
      return json(error.status);
    }
    return json(503); // Preserve the session on network failures and CMS outages.
  }
}
