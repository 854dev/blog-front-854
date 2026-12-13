import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { adminConfig, SESSION_COOKIE, verifySession } from '../../lib/admin-session';

export async function isAdmin(): Promise<boolean> {
  const config = adminConfig();
  if (!config) return false;
  return verifySession(config, (await cookies()).get(SESSION_COOKIE)?.value);
}

// Call at the top of every admin page and every admin server action: actions are public POST endpoints.
export async function requireAdmin(): Promise<void> {
  if (!await isAdmin()) redirect('/admin/login');
}
