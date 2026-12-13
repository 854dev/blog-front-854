import { isPreview } from '../../lib/site';
import { listedPosts, loadSite } from '../../lib/phcms';

export const dynamic = 'force-dynamic';

const escapeXml = (value: string) => value.replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[char]!);

export async function GET() {
  const base = (process.env.SITE_URL ?? 'https://854sw.kr').replace(/\/$/, '');
  const posts = isPreview ? [] : listedPosts(await loadSite());
  const items = posts.map(post => `<item><title>${escapeXml(post.title)}</title><link>${escapeXml(`${base}/posts/${encodeURIComponent(post.slug)}`)}</link><guid isPermaLink="false">${escapeXml(post.uid)}</guid>${post.summary ? `<description>${escapeXml(post.summary)}</description>` : ''}${(post.tags ?? []).map(tag => `<category>${escapeXml(tag)}</category>`).join('')}${post.published_at ? `<pubDate>${new Date(post.published_at).toUTCString()}</pubDate>` : ''}</item>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>854sw Posts</title><link>${escapeXml(`${base}/posts`)}</link><description>개발과 학습의 기록</description>${items}</channel></rss>`;
  return new Response(xml, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8',
    'Cache-Control': 'no-store' } });
}
