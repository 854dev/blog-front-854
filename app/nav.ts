import { connection } from 'next/server';
import { DEFAULT_NAV, loadSite, navItems, type NavItem } from '../lib/phcms';

/** Header menu. Never throws: the root layout has no error boundary, so a CMS failure falls back to the static menu. */
export async function getNav(): Promise<NavItem[]> {
  // Opt into request-time rendering before the try block, so the build never bakes in the fallback menu.
  await connection();
  try {
    return navItems(await loadSite());
  } catch (error) {
    console.error('[nav] PH-CMS topics unavailable; using the static menu', error);
    return DEFAULT_NAV;
  }
}
