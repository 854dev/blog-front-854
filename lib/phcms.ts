import { isPreview } from './site.ts';

export const CHANNEL = '854sw-blog';
const PAGE_SIZE = 100;

export type Post = {
  uid: string;
  slug: string;
  title: string;
  summary: string | null;
  published_at: string | null;
  detail?: { text: string | null } | null;
  parent?: { type: string; slug: string | null } | null;
  parent_content?: { status: string } | null;
  status: string;
  type: string;
};

function isPublicPost(value: unknown): value is Post {
  if (!value || typeof value !== 'object') return false;
  const p = value as Partial<Post>;
  return p.type === 'post' && p.status === 'published' &&
    typeof p.uid === 'string' && typeof p.slug === 'string' && !!p.slug &&
    typeof p.title === 'string' && (p.summary === null || typeof p.summary === 'string') &&
    p.parent?.type === 'topic' && p.parent_content?.status === 'published';
}

export function apiUrl(path: string): URL {
  const base = process.env.PHCMS_API_BASE_URL ?? (process.env.NODE_ENV === 'development' ? 'http://localhost:8000/api' : undefined);
  if (!base) throw new Error('PHCMS_API_BASE_URL is required');
  return new URL(`${base.replace(/\/$/, '')}/channels/${CHANNEL}/${path.replace(/^\//, '')}`);
}

async function get(path: string): Promise<unknown> {
  const url = apiUrl(path);
  // The base URL is server configuration, never a user-controlled URL.
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(5000) });
  if (response.status === 404 && path.startsWith('contents/')) return null;
  if (!response.ok) throw new Error(`PH-CMS returned HTTP ${response.status}`);
  return response.json();
}

export async function getPosts(): Promise<Post[]> {
  if (isPreview) return (await import('./preview.ts')).previewPosts;
  const posts: Post[] = [];
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({ type: 'post', status: 'published',
      withParent: 'true', orderBy: 'published_at', orderDir: 'desc', limit: String(PAGE_SIZE), page: String(page) });
    const result = await get(`contents?${params}`) as { content?: unknown[]; totalPages?: number };
    if (!Array.isArray(result.content) || typeof result.totalPages !== 'number') throw new Error('Invalid PH-CMS response');
    posts.push(...result.content.filter(isPublicPost));
    if (page >= result.totalPages) return posts;
  }
}

export async function getPost(slug: string): Promise<Post | null> {
  if (isPreview) return (await import('./preview.ts')).previewPosts.find(post => post.slug === slug) ?? null;
  // ponytail: O(all posts) slug lookup; add a channel-scoped slug API if volume makes this slow.
  // Resolve the slug through the channel-scoped public list: the detail endpoint takes a UID.
  const listed = (await getPosts()).find(post => post.slug === slug);
  if (!listed) return null;
  const detail = await get(`contents/${encodeURIComponent(listed.uid)}?withDetail=true&withParent=true`);
  return isPublicPost(detail) && (detail as Post).uid === listed.uid ? detail as Post : null;
}
