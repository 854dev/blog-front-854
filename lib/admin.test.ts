import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mediaAttachmentsFor, mergeTopicAttributes, parsePostForm, parseTopicForm, topicNotes, type AdminContent } from './admin-cms.ts';
const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };

test('post and topic forms are validated before reaching PH-CMS', () => {
  const blocks = { schemaVersion: 1, blocks: [{ id: 'a', type: 'richText', doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '본문' }] }] } }] };
  const ok = parsePostForm(form({ title: ' 제목 ', slug: 'hello-world', summary: '', parentUid: 'cnt_t', status: 'published', tags: ' #Next.js, 회고,, 회고 ', contentBlocks: JSON.stringify(blocks) }));
  assert.deepEqual(ok, { ok: true, value: { type: 'post', title: '제목', slug: 'hello-world', summary: null, parentUid: 'cnt_t', status: 'published', tags: ['Next.js', '회고'], contentBlocks: blocks, text: '본문' } });
  const empty = parsePostForm(form({ title: 't', slug: 'ok', parentUid: 'x', status: 'draft', contentBlocks: '' }));
  assert.ok(empty.ok && empty.value.contentBlocks === null && empty.value.text === '');
  assert.equal(parsePostForm(form({ title: 't', slug: 'ok', parentUid: 'x', status: 'draft', contentBlocks: '{bad' })).ok, false);
  const unsafe = { schemaVersion: 1, blocks: [{ id: 'a', type: 'richText', doc: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x', marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }] }] }] } }] };
  assert.equal(parsePostForm(form({ title: 't', slug: 'ok', parentUid: 'x', status: 'draft', contentBlocks: JSON.stringify(unsafe) })).ok, false);
  assert.equal(parsePostForm(form({ title: 't', slug: 'ok', parentUid: 'x', status: 'draft', tags: Array.from({ length: 21 }, (_, i) => `t${i}`).join(',') })).ok, false);
  assert.equal(parsePostForm(form({ title: 't', slug: 'Bad Slug', parentUid: 'x', status: 'draft' })).ok, false);
  assert.equal(parsePostForm(form({ title: 't', slug: 'ok', parentUid: '', status: 'draft' })).ok, false);
  assert.equal(parsePostForm(form({ title: 't', slug: 'ok', parentUid: 'x', status: 'deleted' })).ok, false);
  assert.equal(parsePostForm(form({ title: '', slug: 'ok', parentUid: 'x', status: 'draft' })).ok, false);
  assert.deepEqual(parseTopicForm(form({ title: 'Article', slug: 'article' })), { ok: true, value: { type: 'topic', title: 'Article', slug: 'article', status: 'draft', sortOrder: 0,
    settings: { showInNav: false, displayMode: 'list', navLabel: null } } });
  assert.deepEqual(parseTopicForm(form({ title: '소개', slug: 'about', status: 'published', showInNav: 'on', displayMode: 'single', navLabel: ' 나 ', sortOrder: '-3' })),
    { ok: true, value: { type: 'topic', title: '소개', slug: 'about', status: 'published', sortOrder: -3, settings: { showInNav: true, displayMode: 'single', navLabel: '나' } } });
  assert.equal(parseTopicForm(form({ title: 'Article', slug: '-x' })).ok, false);
  assert.equal(parseTopicForm(form({ title: 'A', slug: 'admin' })).ok, false, 'reserved slug');
  assert.equal(parseTopicForm(form({ title: 'A', slug: 'a', sortOrder: '1.5' })).ok, false);
  const unknownMode = parseTopicForm(form({ title: 'A', slug: 'a', displayMode: 'grid' }));
  assert.ok(unknownMode.ok && unknownMode.value.settings.displayMode === 'list', 'unknown displayMode falls back to list');
});

test('topic attributes merge keeps unknown keys; media attachments keep existing and add referenced', () => {
  assert.deepEqual(mergeTopicAttributes({ color: 'red', navLabel: 'old', showInNav: true }, { showInNav: false, displayMode: 'single', navLabel: null }),
    { color: 'red', showInNav: false, displayMode: 'single' });
  assert.deepEqual(mergeTopicAttributes(['bad'], { showInNav: true, displayMode: 'list', navLabel: '글' }), { showInNav: true, displayMode: 'list', navLabel: '글' });
  const blocks = { schemaVersion: 1, blocks: [{ id: 'i', type: 'image', mediaUid: 'm2' }] };
  assert.deepEqual(mediaAttachmentsFor(blocks, [{ uid: 'm1' }, { uid: 'm2' }]), ['m1', 'm2']);
  assert.deepEqual(mediaAttachmentsFor(blocks), ['m2']);
  assert.equal(mediaAttachmentsFor(null), undefined);
});

test('topic notes warn about empty or ambiguous single topics and menu overflow', () => {
  const t = (uid: string, attributes: Record<string, unknown>, status = 'published'): AdminContent => ({ uid, type: 'topic', title: uid, slug: uid, summary: null, status: status as 'published', published_at: null, updated_at: '', detail: { text: null, attributes } });
  const p = (uid: string, parent: string, status = 'published'): AdminContent => ({ uid, type: 'post', title: uid, slug: uid, summary: null, status: status as 'published', published_at: null, updated_at: '', parent: { uid: parent, type: 'topic', slug: parent } });
  const topics = [t('a', { displayMode: 'single', showInNav: true }), t('b', { displayMode: 'single', showInNav: true }), t('c', { displayMode: 'single', showInNav: true }), t('d', { showInNav: true }), t('e', { showInNav: true })];
  const notes = topicNotes(topics, [p('1', 'b'), p('2', 'b'), p('3', 'c'), p('4', 'a', 'draft')]);
  assert.match(notes.byTopic.get('a') ?? '', /404/);
  assert.match(notes.byTopic.get('b') ?? '', /2개/);
  assert.equal(notes.byTopic.has('c'), false);
  assert.match(notes.nav ?? '', /5개/);
});
