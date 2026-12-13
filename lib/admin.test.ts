import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createContent, isListed, listContents, parsePostForm, parseTopicForm, serviceKey } from './admin-cms.ts';
import { adminConfig, checkPassword, createSession, loginLocked, recordLoginFailure, resetLoginFailures, verifySession } from './admin-session.ts';

const config = { password: 'correct horse battery', secret: 'x'.repeat(32) };
const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };
const KEY = `phcms_sk_${'a'.repeat(43)}`;

test('admin config requires a long password and session secret', () => {
  assert.equal(adminConfig({}), null);
  assert.equal(adminConfig({ ADMIN_PASSWORD: 'short', ADMIN_SESSION_SECRET: 'x'.repeat(32) }), null);
  assert.equal(adminConfig({ ADMIN_PASSWORD: config.password, ADMIN_SESSION_SECRET: 'short' }), null);
  assert.deepEqual(adminConfig({ ADMIN_PASSWORD: config.password, ADMIN_SESSION_SECRET: config.secret }), config);
});

test('sessions are signed, expire, and are invalidated by a password change', () => {
  const now = Date.UTC(2026, 11, 13);
  const token = createSession(config, now);
  assert.ok(verifySession(config, token, now + 1000));
  assert.ok(!verifySession(config, token, now + 13 * 3600 * 1000), 'expired');
  assert.ok(!verifySession({ ...config, password: 'another long password' }, token, now), 'password changed');
  assert.ok(!verifySession({ ...config, secret: 'y'.repeat(32) }, token, now), 'secret changed');
  const [expires, signature] = token.split('.');
  assert.ok(!verifySession(config, `${Number(expires) + 9999}.${signature}`, now), 'extended expiry');
  for (const bad of [undefined, '', 'abc', `${expires}.`, `${token}.x`]) assert.ok(!verifySession(config, bad, now));
  assert.ok(checkPassword(config, config.password));
  assert.ok(!checkPassword(config, 'wrong'));
});

test('login is throttled after repeated failures', () => {
  resetLoginFailures();
  const now = Date.now();
  for (let i = 0; i < 5; i++) { assert.ok(!loginLocked(now)); recordLoginFailure(now); }
  assert.ok(loginLocked(now));
  assert.ok(!loginLocked(now + 11 * 60 * 1000), 'window expires');
  resetLoginFailures();
});

test('post and topic forms are validated before reaching PH-CMS', () => {
  const ok = parsePostForm(form({ title: ' 제목 ', slug: 'hello-world', summary: '', parentUid: 'cnt_t', status: 'published', text: 'a\r\nb' }));
  assert.deepEqual(ok, { ok: true, value: { type: 'post', title: '제목', slug: 'hello-world', summary: null, parentUid: 'cnt_t', status: 'published', text: 'a\nb' } });
  assert.equal(parsePostForm(form({ title: 't', slug: 'Bad Slug', parentUid: 'x', status: 'draft' })).ok, false);
  assert.equal(parsePostForm(form({ title: 't', slug: 'ok', parentUid: '', status: 'draft' })).ok, false);
  assert.equal(parsePostForm(form({ title: 't', slug: 'ok', parentUid: 'x', status: 'deleted' })).ok, false);
  assert.equal(parsePostForm(form({ title: '', slug: 'ok', parentUid: 'x', status: 'draft' })).ok, false);
  assert.deepEqual(parseTopicForm(form({ title: 'Article', slug: 'article' })), { ok: true, value: { type: 'topic', title: 'Article', slug: 'article', status: 'draft' } });
  assert.equal(parseTopicForm(form({ title: 'Article', slug: '-x' })).ok, false);
});

test('admin CMS calls use the service key server-side and fail closed without it', async () => {
  const prior = { fetch: globalThis.fetch, base: process.env.PHCMS_API_BASE_URL, key: process.env.PHCMS_SERVICE_KEY };
  process.env.PHCMS_API_BASE_URL = 'https://cms.example/api/v2';
  const seen: { url: string; init?: RequestInit }[] = [];
  globalThis.fetch = async (input, init) => {
    seen.push({ url: String(input), init });
    if (init?.method === 'POST') return Response.json({ uid: 'cnt_new' }, { status: 201 });
    return Response.json({ content: [{ uid: 'cnt_1', type: 'topic' }, { uid: 'cnt_2', type: 'post' }], totalPages: 1 });
  };
  try {
    delete process.env.PHCMS_SERVICE_KEY;
    await assert.rejects(listContents('topic'), /HTTP 0/);
    assert.equal(seen.length, 0, 'no request without a key');
    process.env.PHCMS_SERVICE_KEY = 'not-a-key';
    assert.equal(serviceKey(), null);
    process.env.PHCMS_SERVICE_KEY = KEY;
    assert.deepEqual((await listContents('topic')).map(t => t.uid), ['cnt_1']);
    await createContent({ type: 'topic', title: 'T', slug: 't' });
    globalThis.fetch = async (input, init) => {
      seen.push({ url: String(input), init });
      return Response.json({ content: new URL(String(input)).searchParams.get('uids') === 'cnt_mine' ? [{ uid: 'cnt_mine' }] : [] });
    };
    assert.equal(await isListed('cnt_mine'), true);
    assert.equal(await isListed('cnt_other'), false);
    assert.ok(seen.every(s => new Headers(s.init?.headers).get('authorization') === `Bearer ${KEY}`));
    assert.ok(seen.every(s => s.url.startsWith('https://cms.example/api/v2/channels/854sw-blog/contents')));
  } finally {
    globalThis.fetch = prior.fetch;
    for (const [name, value] of [['PHCMS_API_BASE_URL', prior.base], ['PHCMS_SERVICE_KEY', prior.key]] as const) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});
