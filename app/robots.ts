import { isPreview } from '../lib/site';
import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  if (isPreview) return { rules: { userAgent: '*', disallow: '/' } };
  const base = (process.env.SITE_URL ?? 'https://854sw.kr').replace(/\/$/, '');
  return { rules: { userAgent: '*', allow: '/', disallow: '/admin' }, sitemap: `${base}/sitemap.xml` };
}
