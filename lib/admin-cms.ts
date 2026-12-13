import { apiUrl } from './phcms.ts';

// Server-only PH-CMS access for /admin. Uses a PH-CMS service key (agent account, channel manager);
// the key never leaves the server. Only content APIs of the '854sw-blog' channel are called.

export const STATUSES = ['draft', 'published', 'private'] as const;
export type Status = (typeof STATUSES)[number];

export type AdminContent = {
  uid: string;
  type: 'topic' | 'post';
  title: string;
  slug: string | null;
  summary: string | null;
  status: Status;
  published_at: string | null;
  updated_at: string;
  parent?: { uid: string; type: string; slug: string | null } | null;
  detail?: { text: string | null } | null;
};

export class CmsError extends Error {
  readonly status: number;
  readonly userMessage: string;
  constructor(status: number, userMessage: string) {
    super(`PH-CMS returned HTTP ${status}`);
    this.status = status;
    this.userMessage = userMessage;
  }
}

function userMessage(status: number): string {
  if (status === 400) return '입력값을 PH-CMS가 받지 않았습니다. 형식을 확인해 주세요.';
  if (status === 401 || status === 403) return 'PH-CMS 권한이 없습니다. 서비스 키와 채널 관리자 지정을 확인해 주세요.';
  if (status === 404) return '대상을 찾지 못했습니다. 이미 삭제되었을 수 있습니다.';
  if (status === 409) return '같은 slug가 이미 있습니다.';
  return `PH-CMS 요청이 실패했습니다(HTTP ${status}).`;
}

export function serviceKey(env: Record<string, string | undefined> = process.env): string | null {
  const key = env.PHCMS_SERVICE_KEY;
  return key && /^phcms_sk_[A-Za-z0-9_-]{43}$/.test(key) ? key : null;
}

async function call(path: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
  const key = serviceKey();
  if (!key) throw new CmsError(0, 'PHCMS_SERVICE_KEY가 설정되지 않았거나 형식이 올바르지 않습니다.');
  const response = await fetch(apiUrl(path), {
    method: init.method ?? 'GET',
    headers: { authorization: `Bearer ${key}`, ...(init.body ? { 'content-type': 'application/json' } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    // Log the CMS message server-side only; the browser gets a fixed Korean message.
    const detail = await response.json().catch(() => null) as { message?: string } | null;
    console.error(`[admin] PH-CMS ${init.method ?? 'GET'} ${path.split('?')[0]} -> ${response.status} ${detail?.message ?? ''}`);
    throw new CmsError(response.status, userMessage(response.status));
  }
  return response.status === 204 ? null : response.json();
}

export async function listContents(type: 'topic' | 'post'): Promise<AdminContent[]> {
  const items: AdminContent[] = [];
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({ type, withParent: 'true', orderBy: 'created_at', orderDir: 'desc', limit: '100', page: String(page) });
    const result = await call(`contents?${params}`) as { content?: AdminContent[]; totalPages?: number };
    if (!Array.isArray(result.content) || typeof result.totalPages !== 'number') throw new CmsError(502, 'PH-CMS 응답 형식이 올바르지 않습니다.');
    items.push(...result.content.filter(item => item.type === type));
    if (page >= result.totalPages) return items;
  }
}

// PH-CMS lists draft/private items only to their author/owner (not to channel managers), so an item
// not owned by the service-key account disappears from /admin once it leaves 'published'.
export async function isListed(uid: string): Promise<boolean> {
  const result = await call(`contents?${new URLSearchParams({ uids: uid, limit: '1' })}`) as { content?: { uid: string }[] };
  return !!result.content?.some(item => item.uid === uid);
}

export async function getContent(uid: string): Promise<AdminContent | null> {
  try {
    const item = await call(`contents/${encodeURIComponent(uid)}?withDetail=true&withParent=true`) as AdminContent;
    return item.type === 'post' || item.type === 'topic' ? item : null;
  } catch (error) {
    if (error instanceof CmsError && error.status === 404) return null;
    throw error;
  }
}

export async function createContent(body: Record<string, unknown>): Promise<AdminContent> {
  return await call('contents', { method: 'POST', body }) as AdminContent;
}

export async function updateContent(uid: string, body: Record<string, unknown>): Promise<AdminContent> {
  return await call(`contents/${encodeURIComponent(uid)}`, { method: 'PUT', body }) as AdminContent;
}

export async function deleteContent(uid: string): Promise<void> {
  await call(`contents/${encodeURIComponent(uid)}`, { method: 'DELETE' });
}

// ---- Form parsing (pure; unit-tested) ----

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type ParsedForm<T> = { ok: true; value: T } | { ok: false; error: string };

const text = (form: FormData, name: string) => String(form.get(name) ?? '').trim();

function status(form: FormData): Status | null {
  const value = text(form, 'status');
  return (STATUSES as readonly string[]).includes(value) ? value as Status : null;
}

export type TopicInput = { type: 'topic'; title: string; slug: string; status: Status };

export function parseTopicForm(form: FormData): ParsedForm<TopicInput> {
  const title = text(form, 'title'), slug = text(form, 'slug'), state = status(form) ?? 'draft';
  if (!title || title.length > 200) return { ok: false, error: '토픽 이름을 1~200자로 입력해 주세요.' };
  if (!SLUG_PATTERN.test(slug) || slug.length > 100) return { ok: false, error: 'slug는 영문 소문자·숫자·하이픈(-)으로 입력해 주세요.' };
  return { ok: true, value: { type: 'topic', title, slug, status: state } };
}

export type PostInput = { type: 'post'; title: string; slug: string; summary: string | null; parentUid: string; status: Status; text: string };

export function parsePostForm(form: FormData): ParsedForm<PostInput> {
  const title = text(form, 'title'), slug = text(form, 'slug'), summary = text(form, 'summary');
  const parentUid = text(form, 'parentUid'), state = status(form);
  // Keep body whitespace as written; only normalise line endings.
  const body = String(form.get('text') ?? '').replace(/\r\n/g, '\n');
  if (!title || title.length > 200) return { ok: false, error: '제목을 1~200자로 입력해 주세요.' };
  if (!SLUG_PATTERN.test(slug) || slug.length > 100) return { ok: false, error: 'slug는 영문 소문자·숫자·하이픈(-)으로 입력해 주세요.' };
  if (summary.length > 500) return { ok: false, error: '요약은 500자 이하로 입력해 주세요.' };
  if (!parentUid) return { ok: false, error: '토픽을 선택해 주세요.' };
  if (!state) return { ok: false, error: '상태를 선택해 주세요.' };
  if (body.length > 200_000) return { ok: false, error: '본문이 너무 깁니다.' };
  return { ok: true, value: { type: 'post', title, slug, summary: summary || null, parentUid, status: state, text: body } };
}
