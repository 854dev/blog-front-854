// Public rendering of PH-CMS content_blocks. Pure and tolerant: input is CMS data, so anything
// unexpected is skipped (or reduced to its text) instead of failing the page. No HTML strings are
// produced; app/components/blocks.tsx turns this tree into React elements.

export type MediaInfo = { url: string; width?: number; height?: number; type?: string };
export type MediaMap = Record<string, MediaInfo>;

export type RenderNode =
  | { kind: 'text'; text: string }
  | { kind: 'el'; tag: ElementTag; children: RenderNode[] }
  | { kind: 'link'; href: string; external: boolean; title?: string; children: RenderNode[] }
  | { kind: 'image'; src: string; alt: string; width?: number; height?: number; caption?: string }
  | { kind: 'youtube'; videoId: string; caption?: string }
  | { kind: 'video'; src: string; caption?: string }
  | { kind: 'linkCard'; href: string; host: string; title: string; description?: string; siteName?: string };

export type ElementTag = 'p' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'ul' | 'ol' | 'li' | 'blockquote' | 'pre' | 'code' | 'strong' | 'em' | 's' | 'br';

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => !!value && typeof value === 'object' && !Array.isArray(value);
const str = (value: unknown, max = 8_000) => typeof value === 'string' ? value.slice(0, max) : undefined;

const MAX_DEPTH = 20;
const MAX_NODES = 20_000;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;

/** http(s) and mailto only; returns the normalised URL or null. */
export function safeHref(value: unknown, allowMailto = true): string | null {
  if (typeof value !== 'string' || value.length > 2_048) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol === 'http:' || url.protocol === 'https:' || (allowMailto && url.protocol === 'mailto:')) return url.href;
  } catch { /* not a URL */ }
  return null;
}

export function mediaMapFrom(attachments: unknown): MediaMap {
  const map: MediaMap = {};
  if (!Array.isArray(attachments)) return map;
  for (const item of attachments) {
    if (!isObject(item) || typeof item.uid !== 'string') continue;
    const url = safeHref(item.url, false);
    if (!url) continue;
    map[item.uid] = { url, type: str(item.type, 20),
      width: typeof item.width === 'number' ? item.width : undefined, height: typeof item.height === 'number' ? item.height : undefined };
  }
  return map;
}

function blockList(document: unknown): Json[] {
  if (!isObject(document) || !Array.isArray(document.blocks)) return [];
  return document.blocks.filter(isObject).slice(0, 100);
}

export function hasBlocks(document: unknown): boolean {
  return blockList(document).length > 0;
}

/** Media UIDs referenced by image/video blocks (for lookups and mediaAttachments). */
export function referencedMediaUids(document: unknown): string[] {
  const uids = new Set<string>();
  for (const block of blockList(document)) {
    if (block.type === 'image' && typeof block.mediaUid === 'string') uids.add(block.mediaUid);
    const source = block.source;
    if (block.type === 'video' && isObject(source) && source.kind === 'media' && typeof source.mediaUid === 'string') uids.add(source.mediaUid);
  }
  return [...uids];
}

const blockTags: Record<string, ElementTag> = { paragraph: 'p', bullet_list: 'ul', ordered_list: 'ol', list_item: 'li', blockquote: 'blockquote' };

function richText(node: unknown, depth: number, budget: { left: number }): RenderNode[] {
  if (!isObject(node) || depth > MAX_DEPTH || budget.left-- <= 0) return [];
  const children = () => Array.isArray(node.content) ? node.content.flatMap(child => richText(child, depth + 1, budget)) : [];
  switch (node.type) {
    case 'text': {
      const text = str(node.text);
      if (!text) return [];
      let result: RenderNode = { kind: 'text', text };
      let link: { href: string; title?: string } | null = null;
      for (const mark of Array.isArray(node.marks) ? node.marks.filter(isObject).slice(0, 16) : []) {
        if (mark.type === 'code') result = { kind: 'el', tag: 'code', children: [result] };
        else if (mark.type === 'bold') result = { kind: 'el', tag: 'strong', children: [result] };
        else if (mark.type === 'italic') result = { kind: 'el', tag: 'em', children: [result] };
        else if (mark.type === 'strike') result = { kind: 'el', tag: 's', children: [result] };
        else if (mark.type === 'link' && isObject(mark.attrs)) {
          const href = safeHref(mark.attrs.href);
          if (href) link = { href, title: str(mark.attrs.title, 512) || undefined };
        }
      }
      // An unsafe link keeps its text but loses the link.
      return [link ? { kind: 'link', href: link.href, title: link.title, external: !link.href.startsWith('mailto:'), children: [result] } : result];
    }
    case 'hard_break': return [{ kind: 'el', tag: 'br', children: [] }];
    case 'heading': {
      // The page title is the only h1: shift body headings down one level.
      const level = isObject(node.attrs) && typeof node.attrs.level === 'number' ? Math.min(6, Math.max(2, Math.round(node.attrs.level) + 1)) : 2;
      return [{ kind: 'el', tag: `h${level}` as ElementTag, children: children() }];
    }
    case 'code_block': {
      const text = Array.isArray(node.content) ? node.content.map(child => isObject(child) ? str(child.text) ?? '' : '').join('') : '';
      return [{ kind: 'el', tag: 'pre', children: [{ kind: 'el', tag: 'code', children: [{ kind: 'text', text }] }] }];
    }
    case 'doc': return children();
    default: {
      const tag = typeof node.type === 'string' ? blockTags[node.type] : undefined;
      // Unknown node: keep its content, drop the wrapper.
      return tag ? [{ kind: 'el', tag, children: children() }] : children();
    }
  }
}

function caption(block: Json) {
  return str(block.caption, 2_000)?.trim() || undefined;
}

export function youtubeVideoId(value: unknown): string | null {
  return typeof value === 'string' && YOUTUBE_ID.test(value) ? value : null;
}

/** Converts a content block document into a safe render tree. Missing media is skipped. */
export function blocksToTree(document: unknown, media: MediaMap = {}): RenderNode[] {
  const budget = { left: MAX_NODES };
  return blockList(document).flatMap((block): RenderNode[] => {
    switch (block.type) {
      case 'richText':
        return isObject(block.doc) ? richText(block.doc, 0, budget) : [];
      case 'image': {
        const file = typeof block.mediaUid === 'string' ? media[block.mediaUid] : undefined;
        return file ? [{ kind: 'image', src: file.url, alt: str(block.alt, 2_000) ?? '', width: file.width, height: file.height, caption: caption(block) }] : [];
      }
      case 'video': {
        const source = isObject(block.source) ? block.source : {};
        if (source.kind === 'youtube') {
          const videoId = youtubeVideoId(source.videoId);
          return videoId ? [{ kind: 'youtube', videoId, caption: caption(block) }] : [];
        }
        const file = source.kind === 'media' && typeof source.mediaUid === 'string' ? media[source.mediaUid] : undefined;
        return file ? [{ kind: 'video', src: file.url, caption: caption(block) }] : [];
      }
      case 'linkPreview': {
        const href = safeHref(block.url, false);
        if (!href) return [];
        const preview = isObject(block.preview) ? block.preview : {};
        // External preview images are intentionally not rendered (privacy, hotlinking).
        return [{ kind: 'linkCard', href, host: new URL(href).hostname, title: str(preview.title, 2_000)?.trim() || href,
          description: str(preview.description, 300)?.trim() || undefined, siteName: str(preview.siteName, 200)?.trim() || undefined }];
      }
      default:
        return [];
    }
  });
}

function nodeText(node: unknown, depth = 0): string {
  if (!isObject(node) || depth > MAX_DEPTH) return '';
  if (node.type === 'text') return str(node.text) ?? '';
  if (node.type === 'hard_break') return '\n';
  const parts = Array.isArray(node.content) ? node.content.map(child => nodeText(child, depth + 1)) : [];
  // List items go on their own lines; everything else is inline within its block.
  return ['bullet_list', 'ordered_list', 'list_item'].includes(String(node.type)) ? parts.join('\n') : parts.join('');
}

/** Plain-text version of a block document, kept in detail.text for older readers and search. */
export function blocksToPlainText(document: unknown): string {
  const paragraphs: string[] = [];
  for (const block of blockList(document)) {
    if (block.type === 'richText' && isObject(block.doc) && Array.isArray(block.doc.content)) {
      for (const node of block.doc.content) paragraphs.push(nodeText(node));
    } else if (block.type === 'image') {
      const text = caption(block) ?? str(block.alt, 2_000)?.trim();
      if (text) paragraphs.push(text);
    } else if (block.type === 'video' && isObject(block.source) && block.source.kind === 'youtube') {
      const href = safeHref(block.source.url, false);
      if (href) paragraphs.push(href);
    } else if (block.type === 'linkPreview') {
      const href = safeHref(block.url, false);
      if (href) paragraphs.push(href);
    }
  }
  return paragraphs.map(text => text.trim()).filter(Boolean).join('\n\n');
}

/** Turns legacy plain text into an equivalent block document (blank line = paragraph, newline = break). */
export function textToBlockDocument(text: string | null | undefined): { schemaVersion: 1; blocks: [{ id: string; type: 'richText'; doc: { type: 'doc'; content: Json[] } }] } | undefined {
  const paragraphs = (text ?? '').replace(/\r\n/g, '\n').split(/\n{2,}/).map(part => part.trim()).filter(Boolean);
  if (!paragraphs.length) return undefined;
  const content = paragraphs.slice(0, 1_000).map(paragraph => ({
    type: 'paragraph',
    content: paragraph.split('\n').flatMap((line, index) => [
      ...(index ? [{ type: 'hard_break' }] : []),
      ...(line ? [{ type: 'text', text: line.slice(0, 8_000) }] : []),
    ]),
  }));
  return { schemaVersion: 1, blocks: [{ id: 'text', type: 'richText', doc: { type: 'doc', content } }] };
}
