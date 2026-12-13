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
