import { isPreview } from '../lib/site';
import type { MetadataRoute } from 'next';
import { listedPosts, loadSite, pickSingle, postsOfTopic, RESERVED_TOPIC_SLUGS, topicHref, TOPIC_SLUG } from '../lib/phcms';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (isPreview) return [];
  const base = (process.env.SITE_URL ?? 'https://854sw.kr').replace(/\/$/, '');
  const site = await loadSite();
  // Topic pages that render: list topics, and single topics with a published post.
  const topics = site.topics.filter(topic => TOPIC_SLUG.test(topic.slug) && !RESERVED_TOPIC_SLUGS.has(topic.slug) &&
    (topic.settings.displayMode === 'list' || pickSingle(postsOfTopic(site, topic))));
  const urls = new Map<string, MetadataRoute.Sitemap[number]>();
  for (const path of ['/', '/posts', '/about', '/projects']) urls.set(path, { url: `${base}${path}` });
  for (const topic of topics) urls.set(topicHref(topic), { url: `${base}${topicHref(topic)}` });
  for (const post of listedPosts(site)) urls.set(post.uid, { url: `${base}/posts/${encodeURIComponent(post.slug)}`, lastModified: post.published_at ?? undefined });
  return [...urls.values()];
}
