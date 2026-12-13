import { cache } from 'react';
import { isPreview } from './site.ts';
import { mediaMapFrom, referencedMediaUids, safeHref, type MediaMap } from './blocks.ts';
export { tagCounts } from './tags.ts';
import { topicSettings, type TopicSettings } from './topic-settings.ts';
export { topicSettings, type DisplayMode, type TopicSettings } from './topic-settings.ts';

export const CHANNEL = '854sw-blog';
const PAGE_SIZE = 100;

export type Topic = {
  uid: string;
  slug: string;
  title: string;
  summary: string | null;
  status: string;
  sort_order: number;
  settings: TopicSettings;
};

export type Post = {
  uid: string;
  slug: string;
  title: string;
  summary: string | null;
  published_at: string | null;
  sort_order?: number;
  tags?: string[];
  detail?: { text: string | null; content_blocks?: unknown; media_attachments?: unknown } | null;
  parent?: { uid?: string; type: string; slug: string | null } | null;
  parent_content?: { status: string } | null;
  status: string;
  type: string;
  // Filled from the topic list (not part of the CMS response).
  topic?: { slug: string; title: string };
};

// Topic slugs that can never be topic pages: these paths belong to the app.
export const RESERVED_TOPIC_SLUGS = new Set(['admin', 'posts', 'api', 'rss', 'sitemap', 'robots', 'icon']);
// Static pages a published single topic with the same slug may replace.
export const REPLACEABLE_PAGES = ['about', 'projects'] as const;
export const TOPIC_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_NAV_TOPICS = 4;

const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);

function cleanTags(value: unknown): string[] {
  return Array.isArray(value) ? [...new Set(value.filter((tag): tag is string => typeof tag === 'string').map(tag => tag.trim()).filter(Boolean))] : [];
}

function isPublicPost(value: unknown): value is Post {
  if (!isObject(value)) return false;
  const p = value as Partial<Post>;
  return p.type === 'post' && p.status === 'published' &&
    typeof p.uid === 'string' && typeof p.slug === 'string' && !!p.slug &&
    typeof p.title === 'string' && (p.summary === null || typeof p.summary === 'string') &&
    p.parent?.type === 'topic' && p.parent_content?.status === 'published';
}

function toTopic(value: unknown): Topic | null {
  if (!isObject(value) || value.type !== 'topic' || value.status !== 'published') return null;
  if (typeof value.uid !== 'string' || typeof value.slug !== 'string' || !value.slug || typeof value.title !== 'string') return null;
  const detail = isObject(value.detail) ? value.detail : {};
  return { uid: value.uid, slug: value.slug, title: value.title, summary: typeof value.summary === 'string' ? value.summary : null,
    status: value.status, sort_order: typeof value.sort_order === 'number' ? value.sort_order : 0, settings: topicSettings(detail.attributes) };
}

export function apiRoot(): string {
  const base = process.env.PHCMS_API_BASE_URL ?? (process.env.NODE_ENV === 'development' ? 'http://localhost:8000/api' : undefined);
  if (!base) throw new Error('PHCMS_API_BASE_URL is required');
  return base.replace(/\/$/, '');
}

export function apiUrl(path: string): URL {
  return new URL(`${apiRoot()}/channels/${CHANNEL}/${path.replace(/^\//, '')}`);
}

async function get(path: string): Promise<unknown> {
  const url = apiUrl(path);
  // The base URL is server configuration, never a user-controlled URL.
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (response.status === 404 && path.startsWith('contents/')) return null;
  if (!response.ok) throw new Error(`PH-CMS returned HTTP ${response.status}`);
  return response.json();
}

async function listAll(params: Record<string, string>): Promise<unknown[]> {
  const items: unknown[] = [];
  for (let page = 1; ; page++) {
    const query = new URLSearchParams({ ...params, limit: String(PAGE_SIZE), page: String(page) });
    const result = await get(`contents?${query}`) as { content?: unknown[]; totalPages?: number };
    if (!Array.isArray(result.content) || typeof result.totalPages !== 'number') throw new Error('Invalid PH-CMS response');
    items.push(...result.content);
    if (page >= result.totalPages) return items;
  }
}

// React cache(): one CMS round trip per request even when layout, metadata and page all ask.
export const getTopics = cache(async (): Promise<Topic[]> => {
  if (isPreview) return (await import('./preview.ts')).previewTopics;
  const items = await listAll({ type: 'topic', status: 'published', withDetail: 'true', orderBy: 'sort_order', orderDir: 'asc' });
  return items.map(toTopic).filter((topic): topic is Topic => !!topic);
});

/** All published posts under a published topic, newest first (any display mode). */
export const getPosts = cache(async (): Promise<Post[]> => {
  if (isPreview) return (await import('./preview.ts')).previewPosts;
  const items = await listAll({ type: 'post', status: 'published', withParent: 'true', orderBy: 'published_at', orderDir: 'desc' });
  return items.filter(isPublicPost).map(post => ({ ...post, tags: cleanTags(post.tags) }));
});

export type Site = { topics: Topic[]; posts: Post[] };

export const loadSite = cache(async (): Promise<Site> => {
  const [topics, posts] = await Promise.all([getTopics(), getPosts()]);
  return withTopics(topics, posts);
});

/** Attaches topic slug/title to each post (by parent uid, then slug). */
export function withTopics(topics: Topic[], posts: Post[]): Site {
  const byUid = new Map(topics.map(topic => [topic.uid, topic]));
  const bySlug = new Map(topics.map(topic => [topic.slug, topic]));
  return { topics, posts: posts.map(post => {
    const topic = (post.parent?.uid && byUid.get(post.parent.uid)) || (post.parent?.slug ? bySlug.get(post.parent.slug) : undefined);
    return { ...post, topic: topic ? { slug: topic.slug, title: topic.title } : post.parent?.slug ? { slug: post.parent.slug, title: post.parent.slug } : undefined };
  }) };
}

export function topicBySlug(site: Site, slug: string): Topic | undefined {
  return site.topics.find(topic => topic.slug === slug);
}

export function postsOfTopic(site: Site, topic: Topic): Post[] {
  return site.posts.filter(post => post.topic?.slug === topic.slug);
}

function singleSlugs(site: Site): Set<string> {
  return new Set(site.topics.filter(topic => topic.settings.displayMode === 'single').map(topic => topic.slug));
}

/** Posts that appear in lists, search, RSS and the sitemap: everything except single-topic pages. */
export function listedPosts(site: Site): Post[] {
  const single = singleSlugs(site);
  return site.posts.filter(post => !post.topic || !single.has(post.topic.slug));
}

/** The post a single topic shows: lowest sort_order, then newest. */
export function pickSingle(posts: Post[]): Post | null {
  return [...posts].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
    (b.published_at ?? '').localeCompare(a.published_at ?? ''))[0] ?? null;
}

export function topicHref(topic: Pick<Topic, 'slug'>): string {
  return `/${topic.slug}`;
}

export type NavItem = { href: string; label: string };
export const DEFAULT_NAV: NavItem[] = [{ href: '/', label: '홈' }, { href: '/posts', label: '글' }, { href: '/projects', label: '프로젝트' }, { href: '/about', label: '소개' }];

/** Header menu: fixed items, then nav topics in sort_order, then static pages no topic has claimed. */
export function navItems(site: Site): NavItem[] {
  const topics = site.topics.filter(topic => topic.settings.showInNav && !RESERVED_TOPIC_SLUGS.has(topic.slug) && TOPIC_SLUG.test(topic.slug) &&
    (topic.settings.displayMode === 'list' || postsOfTopic(site, topic).length > 0)).slice(0, MAX_NAV_TOPICS);
  const claimed = new Set(site.topics.map(topic => topic.slug));
  const statics = DEFAULT_NAV.filter(item => REPLACEABLE_PAGES.some(slug => item.href === `/${slug}` && !claimed.has(slug)));
  return [DEFAULT_NAV[0], DEFAULT_NAV[1], ...topics.map(topic => ({ href: topicHref(topic), label: topic.settings.navLabel ?? topic.title })), ...statics];
}

export async function getPostDetail(uid: string): Promise<Post | null> {
  if (isPreview) return (await import('./preview.ts')).previewPosts.find(post => post.uid === uid) ?? null;
  const detail = await get(`contents/${encodeURIComponent(uid)}?withDetail=true&withParent=true`);
  return isPublicPost(detail) && detail.uid === uid ? { ...detail, tags: cleanTags(detail.tags) } : null;
}

export async function getPost(slug: string): Promise<Post | null> {
  // ponytail: O(all posts) slug lookup; add a channel-scoped slug API if volume makes this slow.
  // Resolve the slug through the channel-scoped public list: the detail endpoint takes a UID.
  const listed = (await getPosts()).find(post => post.slug === slug);
  return listed ? getPostDetail(listed.uid) : null;
}

const MAX_MEDIA_LOOKUPS = 20;

/** Media for a post's blocks: detail.media_attachments first, then anonymous GET /media/:uid for the rest. */
export async function resolveMedia(post: Pick<Post, 'detail'>): Promise<MediaMap> {
  const map = mediaMapFrom(post.detail?.media_attachments);
  const missing = referencedMediaUids(post.detail?.content_blocks).filter(uid => !map[uid]).slice(0, MAX_MEDIA_LOOKUPS);
  if (!missing.length || isPreview) return map;
  await Promise.all(missing.map(async uid => {
    try {
      const response = await fetch(`${apiRoot()}/media/${encodeURIComponent(uid)}`, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (!response.ok) return;
      const media = await response.json() as Record<string, unknown>;
      const url = safeHref(media.url, false);
      if (url) map[uid] = { url, width: typeof media.width === 'number' ? media.width : undefined, height: typeof media.height === 'number' ? media.height : undefined };
    } catch { /* missing media is skipped when rendering */ }
  }));
  return map;
}
