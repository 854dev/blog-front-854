// Client-safe helpers (no server imports): used by the post browser.

/** Unique tags with post counts, most used first. */
export function tagCounts(posts: { tags?: string[] }[]): { tag: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const post of posts) for (const tag of new Set(post.tags ?? [])) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, 'ko'));
}

export const MAX_TAGS = 20;
export const MAX_TAG_LENGTH = 40;

/** Comma-separated input -> trimmed, de-duplicated tags ('#' prefix dropped). */
export function parseTags(input: string): { ok: true; tags: string[] } | { ok: false; error: string } {
  const tags = [...new Set(input.split(',').map(tag => tag.trim().replace(/^#+/, '').trim()).filter(Boolean))];
  if (tags.length > MAX_TAGS) return { ok: false, error: `태그는 ${MAX_TAGS}개까지 입력할 수 있습니다.` };
  if (tags.some(tag => tag.length > MAX_TAG_LENGTH)) return { ok: false, error: `태그는 ${MAX_TAG_LENGTH}자 이하로 입력해 주세요.` };
  return { ok: true, tags };
}
