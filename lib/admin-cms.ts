import { apiUrl, MAX_NAV_TOPICS, RESERVED_TOPIC_SLUGS, topicSettings, type DisplayMode } from './phcms.ts';
import { ContentBlockDocumentSchema, MAX_CONTENT_BLOCK_DOCUMENT_BYTES, type ContentBlockDocument } from './content-block.schema.ts';
import { blocksToPlainText, referencedMediaUids } from './blocks.ts';
import { parseTags } from './tags.ts';

// Server-only PH-CMS access using the current administrator JWT.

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
  sort_order?: number;
  tags?: string[];
  parent?: { uid: string; type: string; slug: string | null } | null;
  detail?: { text: string | null; content_blocks?: unknown; attributes?: Record<string, unknown>; media_attachments?: { uid: string; url: string; width?: number; height?: number; type?: string }[] } | null;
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
  if (status === 401 || status === 403) return 'PH-CMS 권한이 없습니다. 로그인 상태와 관리자 역할을 확인해 주세요.';
  if (status === 404) return '대상을 찾지 못했습니다. 이미 삭제되었을 수 있습니다.';
  if (status === 409) return '같은 slug가 이미 있습니다.';
  return `PH-CMS 요청이 실패했습니다(HTTP ${status}).`;
}

async function call(path: string, init: { method?: string; body?: unknown } = {}): Promise<unknown> {
  const { adminAccess } = await import('../app/admin/auth.ts');
  const key = await adminAccess();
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
    // Topics need detail.attributes (menu settings) and come in menu order.
    const params = new URLSearchParams(type === 'topic'
      ? { type, withDetail: 'true', orderBy: 'sort_order', orderDir: 'asc', limit: '100', page: String(page) }
      : { type, withParent: 'true', orderBy: 'created_at', orderDir: 'desc', limit: '100', page: String(page) });
    const result = await call(`contents?${params}`) as { content?: AdminContent[]; totalPages?: number };
    if (!Array.isArray(result.content) || typeof result.totalPages !== 'number') throw new CmsError(502, 'PH-CMS 응답 형식이 올바르지 않습니다.');
    items.push(...result.content.filter(item => item.type === type));
    if (page >= result.totalPages) return items;
  }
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

export type TopicSettingsInput = { showInNav: boolean; displayMode: DisplayMode; navLabel: string | null };
export type TopicInput = { type: 'topic'; title: string; slug: string; status: Status; sortOrder: number; settings: TopicSettingsInput };

export function parseTopicForm(form: FormData): ParsedForm<TopicInput> {
  const title = text(form, 'title'), slug = text(form, 'slug'), state = status(form) ?? 'draft';
  const navLabel = text(form, 'navLabel'), order = text(form, 'sortOrder') || '0';
  const displayMode = text(form, 'displayMode') === 'single' ? 'single' : 'list';
  if (!title || title.length > 200) return { ok: false, error: '토픽 이름을 1~200자로 입력해 주세요.' };
  if (!SLUG_PATTERN.test(slug) || slug.length > 100) return { ok: false, error: 'slug는 영문 소문자·숫자·하이픈(-)으로 입력해 주세요.' };
  if (RESERVED_TOPIC_SLUGS.has(slug)) return { ok: false, error: `'${slug}'는 블로그가 쓰는 주소라 토픽 slug로 쓸 수 없습니다.` };
  if (navLabel.length > 20) return { ok: false, error: '메뉴 이름은 20자 이하로 입력해 주세요.' };
  if (!/^-?\d{1,4}$/.test(order)) return { ok: false, error: '메뉴 순서는 -9999~9999 사이 정수로 입력해 주세요.' };
  return { ok: true, value: { type: 'topic', title, slug, status: state, sortOrder: Number(order),
    settings: { showInNav: form.get('showInNav') === 'on', displayMode, navLabel: navLabel || null } } };
}

/** Writes /admin's keys into the topic's attributes and keeps every other key (PUT replaces attributes wholesale). */
export function mergeTopicAttributes(existing: unknown, settings: TopicSettingsInput): Record<string, unknown> {
  const base = existing && typeof existing === 'object' && !Array.isArray(existing) ? { ...existing as Record<string, unknown> } : {};
  base.showInNav = settings.showInNav;
  base.displayMode = settings.displayMode;
  if (settings.navLabel) base.navLabel = settings.navLabel; else delete base.navLabel;
  return base;
}

export { topicSettings };

export type PostInput = {
  type: 'post'; title: string; slug: string; summary: string | null; parentUid: string; status: Status;
  tags: string[]; contentBlocks: ContentBlockDocument | null; text: string;
};

export function parsePostForm(form: FormData): ParsedForm<PostInput> {
  const title = text(form, 'title'), slug = text(form, 'slug'), summary = text(form, 'summary');
  const parentUid = text(form, 'parentUid'), state = status(form);
  if (!title || title.length > 200) return { ok: false, error: '제목을 1~200자로 입력해 주세요.' };
  if (!SLUG_PATTERN.test(slug) || slug.length > 100) return { ok: false, error: 'slug는 영문 소문자·숫자·하이픈(-)으로 입력해 주세요.' };
  if (summary.length > 500) return { ok: false, error: '요약은 500자 이하로 입력해 주세요.' };
  if (!parentUid) return { ok: false, error: '토픽을 선택해 주세요.' };
  if (!state) return { ok: false, error: '상태를 선택해 주세요.' };
  const tags = parseTags(String(form.get('tags') ?? ''));
  if (!tags.ok) return tags;
  // The block editor posts its document as JSON; an empty editor posts nothing.
  const raw = String(form.get('contentBlocks') ?? '').trim();
  let contentBlocks: ContentBlockDocument | null = null;
  if (raw && raw !== 'null') {
    if (new TextEncoder().encode(raw).byteLength > MAX_CONTENT_BLOCK_DOCUMENT_BYTES) return { ok: false, error: '본문이 너무 깁니다(256KB 이하).' };
    let json: unknown;
    try { json = JSON.parse(raw); } catch { return { ok: false, error: '본문 데이터를 읽지 못했습니다.' }; }
    const parsed = ContentBlockDocumentSchema.safeParse(json);
    if (!parsed.success) return { ok: false, error: `본문 형식을 확인해 주세요: ${parsed.error.issues[0]?.message ?? '알 수 없는 오류'}` };
    contentBlocks = parsed.data;
  }
  // detail.text mirrors the blocks as plain text for readers that only know text.
  return { ok: true, value: { type: 'post', title, slug, summary: summary || null, parentUid, status: state, tags: tags.tags,
    contentBlocks, text: contentBlocks ? blocksToPlainText(contentBlocks) : '' } };
}

/** mediaAttachments must list every media UID a block references; existing attachments are kept (sync replaces the list). */
export function mediaAttachmentsFor(contentBlocks: unknown, existing: { uid: string }[] = []): string[] | undefined {
  const uids = [...new Set([...existing.map(item => item.uid), ...referencedMediaUids(contentBlocks)])];
  return uids.length ? uids : undefined;
}

export type TopicNotes = { nav: string | null; byTopic: Map<string, string> };

/** Warnings shown in /admin for menu overflow and single topics that show nothing or have several candidates. */
export function topicNotes(topics: AdminContent[], posts: AdminContent[]): TopicNotes {
  const published = (topic: AdminContent) => posts.filter(post => post.parent?.uid === topic.uid && post.status === 'published');
  const byTopic = new Map<string, string>();
  for (const topic of topics) {
    const settings = topicSettings(topic.detail?.attributes);
    if (settings.displayMode !== 'single') continue;
    const count = published(topic).length;
    if (count === 0) byTopic.set(topic.uid, '발행된 글이 없어 페이지가 404이고 메뉴에도 나오지 않습니다.');
    else if (count > 1) byTopic.set(topic.uid, `발행된 글이 ${count}개입니다. 순서(sort_order)가 가장 낮고, 같으면 가장 최근 글 하나만 보입니다.`);
  }
  const inNav = topics.filter(topic => topic.status === 'published' && topicSettings(topic.detail?.attributes).showInNav).length;
  const nav = inNav > MAX_NAV_TOPICS ? `메뉴에 표시할 토픽이 ${inNav}개입니다. 순서대로 ${MAX_NAV_TOPICS}개까지만 메뉴에 나옵니다.` : null;
  return { nav, byTopic };
}
