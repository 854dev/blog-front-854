import { isPreview } from '../lib/site';
import type { MetadataRoute } from 'next';
import { getPosts } from '../lib/phcms';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (isPreview) return [];
  const base = (process.env.SITE_URL ?? 'https://854sw.kr').replace(/\/$/, '');
  const posts = await getPosts();
  return [
    { url: `${base}/` }, { url: `${base}/posts` }, { url: `${base}/about` }, { url: `${base}/projects` },
    ...posts.map(post => ({ url: `${base}/posts/${encodeURIComponent(post.slug)}`,
      lastModified: post.published_at ?? undefined })),
  ];
}
