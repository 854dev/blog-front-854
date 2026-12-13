import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocksToPlainText, blocksToTree, mediaMapFrom, referencedMediaUids, safeHref, textToBlockDocument, type RenderNode } from './blocks.ts';
import { blockDocumentToEditor, editorToBlockDocument } from './content-block-adapter.ts';
import { ContentBlockDocumentSchema } from './content-block.schema.ts';

const text = (value: string, marks?: object[]) => ({ type: 'text', text: value, ...(marks ? { marks } : {}) });
const rich = (...content: object[]) => ({ id: 'r1', type: 'richText', doc: { type: 'doc', content } });
const doc = (...blocks: object[]) => ({ schemaVersion: 1, blocks });

test('rich text becomes a safe tree: headings shift down, marks nest, unsafe links lose the link', () => {
  const tree = blocksToTree(doc(rich(
    { type: 'heading', attrs: { level: 1 }, content: [text('제목')] },
    { type: 'heading', attrs: { level: 6 }, content: [text('작은 제목')] },
    { type: 'paragraph', content: [
      text('굵게', [{ type: 'bold' }, { type: 'italic' }]),
      { type: 'hard_break' },
      text('링크', [{ type: 'link', attrs: { href: 'https://example.com/a?b=1' } }]),
      text('메일', [{ type: 'link', attrs: { href: 'mailto:me@example.com' } }]),
      text('위험', [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }]),
    ] },
    { type: 'code_block', content: [text('<script>x</script>')] },
    { type: 'bullet_list', content: [{ type: 'list_item', content: [{ type: 'paragraph', content: [text('항목')] }] }] },
    { type: 'mystery', content: [text('남는 글자')] },
  )));
  assert.deepEqual(tree[0], { kind: 'el', tag: 'h2', children: [{ kind: 'text', text: '제목' }] });
  assert.equal((tree[1] as { tag: string }).tag, 'h6');
  const paragraph = tree[2] as Extract<RenderNode, { kind: 'el' }>;
  assert.deepEqual(paragraph.children[0], { kind: 'el', tag: 'em', children: [{ kind: 'el', tag: 'strong', children: [{ kind: 'text', text: '굵게' }] }] });
  assert.deepEqual(paragraph.children[1], { kind: 'el', tag: 'br', children: [] });
  assert.deepEqual(paragraph.children[2], { kind: 'link', href: 'https://example.com/a?b=1', title: undefined, external: true, children: [{ kind: 'text', text: '링크' }] });
  assert.equal((paragraph.children[3] as { external: boolean }).external, false);
  assert.deepEqual(paragraph.children[4], { kind: 'text', text: '위험' });
  assert.deepEqual(tree[3], { kind: 'el', tag: 'pre', children: [{ kind: 'el', tag: 'code', children: [{ kind: 'text', text: '<script>x</script>' }] }] });
  assert.equal((tree[4] as { tag: string }).tag, 'ul');
  assert.deepEqual(tree[5], { kind: 'text', text: '남는 글자' });
});

test('media blocks use attachments, skip missing media, and validate YouTube ids and link cards', () => {
  const media = mediaMapFrom([{ uid: 'm1', url: 'https://cdn.example/a.png', width: 800, height: 600 }, { uid: 'bad', url: 'javascript:x' }, 'junk']);
  assert.deepEqual(Object.keys(media), ['m1']);
  const tree = blocksToTree(doc(
    { id: 'i1', type: 'image', mediaUid: 'm1', alt: '대체', caption: ' 캡션 ' },
    { id: 'i2', type: 'image', mediaUid: 'missing' },
    { id: 'v1', type: 'video', source: { kind: 'youtube', url: 'https://youtu.be/dQw4w9WgXcQ', videoId: 'dQw4w9WgXcQ' } },
    { id: 'v2', type: 'video', source: { kind: 'youtube', url: 'x', videoId: '"><script>' } },
    { id: 'l1', type: 'linkPreview', url: 'https://example.com/post', preview: { title: '제목', imageUrl: 'https://tracker.example/p.gif' } },
    { id: 'l2', type: 'linkPreview', url: 'javascript:alert(1)' },
  ), media);
  assert.deepEqual(tree, [
    { kind: 'image', src: 'https://cdn.example/a.png', alt: '대체', width: 800, height: 600, caption: '캡션' },
    { kind: 'youtube', videoId: 'dQw4w9WgXcQ', caption: undefined },
    { kind: 'linkCard', href: 'https://example.com/post', host: 'example.com', title: '제목', description: undefined, siteName: undefined },
  ]);
  assert.deepEqual(referencedMediaUids(doc({ id: 'a', type: 'image', mediaUid: 'm1' }, { id: 'b', type: 'video', source: { kind: 'media', mediaUid: 'm2' } })), ['m1', 'm2']);
});

test('malformed documents render nothing instead of throwing', () => {
  for (const bad of [null, undefined, 'x', 42, {}, { blocks: 'x' }, { blocks: [null, 1, { type: 'richText', doc: 'x' }] }]) {
    assert.deepEqual(blocksToTree(bad), []);
    assert.equal(blocksToPlainText(bad), '');
  }
  // Deep nesting is cut off instead of recursing without limit.
  let node: object = text('deep');
  for (let i = 0; i < 100; i++) node = { type: 'blockquote', content: [node] };
  assert.doesNotThrow(() => blocksToTree(doc(rich(node))));
  assert.equal(safeHref('ftp://example.com'), null);
  assert.equal(safeHref('mailto:a@b.c', false), null);
});

test('plain text mirrors blocks; legacy text converts to an equivalent valid document', () => {
  const document = doc(rich(
    { type: 'heading', attrs: { level: 2 }, content: [text('제목')] },
    { type: 'paragraph', content: [text('첫 줄'), { type: 'hard_break' }, text('둘째 줄')] },
    { type: 'ordered_list', content: [
      { type: 'list_item', content: [{ type: 'paragraph', content: [text('하나')] }] },
      { type: 'list_item', content: [{ type: 'paragraph', content: [text('둘')] }] },
    ] },
  ), { id: 'l', type: 'linkPreview', url: 'https://example.com/' });
  assert.equal(blocksToPlainText(document), '제목\n\n첫 줄\n둘째 줄\n\n하나\n둘\n\nhttps://example.com/');
  const converted = textToBlockDocument('첫 문단\n줄바꿈\r\n\r\n\n둘째 문단');
  assert.ok(ContentBlockDocumentSchema.safeParse(converted).success);
  assert.equal(blocksToPlainText(converted), '첫 문단\n줄바꿈\n\n둘째 문단');
  assert.equal(textToBlockDocument('  \n\n '), undefined);
});

test('editor adapter round-trips blocks, keeping media blocks as they are', () => {
  const document = {
    schemaVersion: 1 as const,
    blocks: [
      { id: 'a', type: 'richText' as const, doc: { type: 'doc' as const, content: [
        { type: 'paragraph', content: [text('안녕', [{ type: 'bold' }])] },
        { type: 'blockquote', content: [text('인용 1'), { type: 'hard_break' }, text('인용 2')] },
        { type: 'bullet_list', content: [{ type: 'list_item', content: [{ type: 'paragraph', content: [text('항목')] }] }] },
      ] } },
      { id: 'img', type: 'image' as const, mediaUid: 'm1', alt: '사진' },
      { id: 'yt', type: 'video' as const, source: { kind: 'youtube' as const, url: 'https://youtu.be/dQw4w9WgXcQ', videoId: 'dQw4w9WgXcQ' } },
    ],
  };
  assert.ok(ContentBlockDocumentSchema.safeParse(document).success);
  const editor = blockDocumentToEditor(document);
  assert.deepEqual(editor.content?.map(node => node.type), ['paragraph', 'blockquote', 'bulletList', 'cmsMedia', 'cmsMedia']);
  const back = editorToBlockDocument(editor);
  assert.ok(ContentBlockDocumentSchema.safeParse(back).success);
  assert.deepEqual(back, document);
});
