import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getPost, getPosts } from './phcms.ts';

test('only public posts with a public topic are displayed and detail is rechecked', async () => {
  const prior = globalThis.fetch;
  const base = process.env.PHCMS_API_BASE_URL;
  process.env.PHCMS_API_BASE_URL = 'https://cms.example/api';
  const publicPost = { uid: 'cnt_1', slug: 'mcp-intro', title: 'MCP', summary: null,
    published_at: null, type: 'post', status: 'published', parent: { type: 'topic', slug: 'article' },
    parent_content: { status: 'published' } };
  let detailStatus = 'published';
  globalThis.fetch = async (input) => {
    const url = String(input);
    assert.ok(url.startsWith('https://cms.example/api/channels/854sw-blog/contents'), url);
    if (url.includes('/contents/cnt_1')) return detailStatus === 'missing' ? new Response(null, { status: 404 }) : Response.json({ ...publicPost, status: detailStatus, detail: { text: 'hello' } });
    return Response.json({ content: [publicPost, { ...publicPost, uid: 'cnt_2', parent_content: { status: 'draft' } },
      { ...publicPost, uid: 'cnt_3', status: 'private' }], totalPages: 1 });
  };
  try {
    assert.deepEqual((await getPosts()).map(p => p.uid), ['cnt_1']);
    assert.equal((await getPost('mcp-intro'))?.detail?.text, 'hello');
    detailStatus = 'private';
    assert.equal(await getPost('mcp-intro'), null);
    detailStatus = 'missing';
    assert.equal(await getPost('mcp-intro'), null);
    assert.equal(await getPost('unknown'), null);
  } finally {
    globalThis.fetch = prior;
    if (base === undefined) delete process.env.PHCMS_API_BASE_URL;
    else process.env.PHCMS_API_BASE_URL = base;
  }
});

test('CMS failures are surfaced rather than replaced with preview content', async () => {
  const prior = globalThis.fetch;
  const base = process.env.PHCMS_API_BASE_URL;
  process.env.PHCMS_API_BASE_URL = 'https://cms.example/api';
  globalThis.fetch = async () => new Response(null, { status: 503 });
  try {
    await assert.rejects(getPosts(), /PH-CMS returned HTTP 503/);
    await assert.rejects(getPost('small-and-clear'), /PH-CMS returned HTTP 503/);
  } finally {
    globalThis.fetch = prior;
    if (base === undefined) delete process.env.PHCMS_API_BASE_URL;
    else process.env.PHCMS_API_BASE_URL = base;
  }
});

import { listedPosts, navItems, pickSingle, postsOfTopic, tagCounts, topicSettings, withTopics, getTopics, DEFAULT_NAV, type Post, type Topic } from './phcms.ts';

const topic = (slug: string, settings: Partial<Topic['settings']> = {}, sort_order = 0): Topic => ({ uid: `t-${slug}`, slug, title: slug.toUpperCase(), summary: null,
  status: 'published', sort_order, settings: { showInNav: false, displayMode: 'list', navLabel: null, ...settings } });
const post = (uid: string, topicSlug: string, extra: Partial<Post> = {}): Post => ({ uid, slug: uid, title: uid, summary: null, published_at: '2026-01-01T00:00:00Z',
  status: 'published', type: 'post', parent: { uid: `t-${topicSlug}`, type: 'topic', slug: topicSlug }, parent_content: { status: 'published' }, ...extra });

test('topic settings fall back to safe defaults', () => {
  assert.deepEqual(topicSettings(undefined), { showInNav: false, displayMode: 'list', navLabel: null });
  assert.deepEqual(topicSettings({ showInNav: 'yes', displayMode: 'grid', navLabel: '  ' }), { showInNav: false, displayMode: 'list', navLabel: null });
  assert.deepEqual(topicSettings({ showInNav: true, displayMode: 'single', navLabel: ' 소개 ', other: 1 }), { showInNav: true, displayMode: 'single', navLabel: '소개' });
  assert.equal(topicSettings({ navLabel: 'x'.repeat(50) }).navLabel?.length, 20);
});

test('single topics leave lists; nav follows settings, order, limits and static fallbacks', () => {
  const site = withTopics([
    topic('notes', { showInNav: true, navLabel: '노트' }, 1),
    topic('about', { showInNav: true, displayMode: 'single' }, 2),
    topic('empty', { showInNav: true, displayMode: 'single' }, 3),
    topic('hidden', {}, 4),
    topic('posts', { showInNav: true }, 5),
  ], [post('a', 'notes'), post('b', 'about'), post('c', 'hidden'), post('d', 'unknown')]);
  assert.deepEqual(listedPosts(site).map(p => p.uid), ['a', 'c', 'd']);
  assert.deepEqual(site.posts.find(p => p.uid === 'a')?.topic, { slug: 'notes', title: 'NOTES' });
  assert.deepEqual(postsOfTopic(site, site.topics[1]).map(p => p.uid), ['b']);
  // 'empty' (single, no post) and 'posts' (reserved) are not in the menu; about claims /about; projects falls back to the static page.
  assert.deepEqual(navItems(site), [{ href: '/', label: '홈' }, { href: '/posts', label: '글' }, { href: '/notes', label: '노트' }, { href: '/about', label: 'ABOUT' }, { href: '/projects', label: '프로젝트' }]);
  const many = withTopics(['a', 'b', 'c', 'd', 'e', 'f'].map((slug, i) => topic(slug, { showInNav: true }, i)), []);
  assert.equal(navItems(many).length, 2 + 4 + 2);
  assert.deepEqual(navItems(withTopics([], [])), DEFAULT_NAV);
});

test('single topic shows the lowest sort_order, then the newest post', () => {
  assert.equal(pickSingle([]), null);
  assert.equal(pickSingle([post('old', 'x', { published_at: '2026-01-01' }), post('new', 'x', { published_at: '2026-02-01' })])?.uid, 'new');
  assert.equal(pickSingle([post('new', 'x', { published_at: '2026-02-01', sort_order: 2 }), post('pinned', 'x', { published_at: '2025-01-01', sort_order: 1 })])?.uid, 'pinned');
});

test('tag counts are unique per post and sorted by use', () => {
  assert.deepEqual(tagCounts([{ tags: ['b', 'a', 'a'] }, { tags: ['b'] }, {}]), [{ tag: 'b', count: 2 }, { tag: 'a', count: 1 }]);
});

test('topics are read in menu order with detail and pagination', async () => {
  const prior = globalThis.fetch;
  const base = process.env.PHCMS_API_BASE_URL;
  process.env.PHCMS_API_BASE_URL = 'https://cms.example/api/v2';
  const urls: URL[] = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    urls.push(url);
    const page = Number(url.searchParams.get('page'));
    return Response.json({ totalPages: 2, content: page === 1
      ? [{ uid: 't1', type: 'topic', status: 'published', slug: 'one', title: 'One', summary: null, sort_order: 1, detail: { attributes: { showInNav: true } } }]
      : [{ uid: 't2', type: 'topic', status: 'published', slug: 'two', title: 'Two', summary: 'S', sort_order: 2, detail: null }, { uid: 'bad', type: 'topic', status: 'draft', slug: 'x', title: 'x' }] });
  };
  try {
    const topics = await getTopics();
    assert.deepEqual(topics.map(t => [t.slug, t.settings.showInNav]), [['one', true], ['two', false]]);
    for (const [key, value] of Object.entries({ type: 'topic', status: 'published', withDetail: 'true', orderBy: 'sort_order', orderDir: 'asc' })) assert.equal(urls[0].searchParams.get(key), value);
    assert.equal(urls.length, 2);
  } finally {
    globalThis.fetch = prior;
    if (base === undefined) delete process.env.PHCMS_API_BASE_URL; else process.env.PHCMS_API_BASE_URL = base;
  }
});
