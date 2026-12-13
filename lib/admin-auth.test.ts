import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ACCESS_TTL, REFRESH_TTL, AuthError, loginCms, resolveAdminSession } from './admin-session.ts';

const admin = { uid: 'usr_admin', role: ['admin'], status: 'active' };
test('CMS login requires an active administrator and returns only the token pair', async () => {
  const before = { fetch: globalThis.fetch, base: process.env.PHCMS_API_BASE_URL };
  process.env.PHCMS_API_BASE_URL = 'https://cms.example/api/v2';
  try {
    globalThis.fetch = async (url, init) => {
      assert.equal(String(url), 'https://cms.example/api/v2/auth/admin/login');
      assert.deepEqual(JSON.parse(String(init?.body)), { email: 'admin@example.com', password: 'input-password' });
      assert.equal(init?.cache, 'no-store');
      return Response.json({ user: admin, accessToken: 'access', refreshToken: 'refresh' });
    };
    assert.deepEqual(await loginCms('admin@example.com', 'input-password'), { accessToken: 'access', refreshToken: 'refresh' });
    assert.equal(ACCESS_TTL, 900); assert.equal(REFRESH_TTL, 604800);
    for (const user of [{ ...admin, role: ['user'] }, { ...admin, status: 'suspended' }]) {
      globalThis.fetch = async () => Response.json({ user, accessToken: 'access', refreshToken: 'refresh' });
      await assert.rejects(loginCms('admin@example.com', 'input-password'), (e: unknown) => e instanceof AuthError && e.status === 403);
    }
  } finally {
    globalThis.fetch = before.fetch;
    if (before.base === undefined) delete process.env.PHCMS_API_BASE_URL; else process.env.PHCMS_API_BASE_URL = before.base;
  }
});

test('session checks refresh only once after 401, validate the renewed role, and never refresh on 403/outage', async () => {
  const before = { fetch: globalThis.fetch, base: process.env.PHCMS_API_BASE_URL };
  process.env.PHCMS_API_BASE_URL = 'https://cms.example/api/v2';
  const seen: string[] = [];
  let oldStatus = 401;
  let refreshStatus = 200;
  let renewedRole = ['admin'];
  try {
    globalThis.fetch = async (url, init) => {
      const path = new URL(String(url)).pathname; seen.push(path);
      if (path.endsWith('/refresh')) {
        assert.deepEqual(JSON.parse(String(init?.body)), { refreshToken: 'refresh' });
        return Response.json({ accessToken: 'new', refreshToken: 'renewed' }, { status: refreshStatus });
      }
      const token = new Headers(init?.headers).get('authorization');
      return token === 'Bearer new' ? Response.json({ ...admin, role: renewedRole }) : Response.json(admin, { status: oldStatus });
    };
    assert.deepEqual(await resolveAdminSession('old', 'refresh', true), { accessToken: 'new', tokens: { accessToken: 'new', refreshToken: 'renewed' } });
    assert.equal(seen.filter(p => p.endsWith('/refresh')).length, 1);
    for (const status of [403, 503]) {
      seen.length = 0; oldStatus = status;
      await assert.rejects(resolveAdminSession('old', 'refresh', true), (e: unknown) => e instanceof AuthError && e.status === status);
      assert.equal(seen.length, 1);
    }
    oldStatus = 401; seen.length = 0;
    await assert.rejects(resolveAdminSession('old', 'refresh', false), (e: unknown) => e instanceof AuthError && e.status === 401);
    assert.equal(seen.length, 1, 'server-component reads cannot refresh/set cookies');
    refreshStatus = 401; seen.length = 0;
    await assert.rejects(resolveAdminSession('old', 'refresh', true));
    assert.equal(seen.filter(p => p.endsWith('/refresh')).length, 1, 'no recursive retries');
    refreshStatus = 503;
    await assert.rejects(resolveAdminSession('old', 'refresh', true), (e: unknown) => e instanceof AuthError && e.status === 503);
    refreshStatus = 200; renewedRole = ['user'];
    await assert.rejects(resolveAdminSession('old', 'refresh', true), (e: unknown) => e instanceof AuthError && e.status === 403);
    oldStatus = 200; seen.length = 0;
    assert.deepEqual(await resolveAdminSession('old', 'refresh', true), { accessToken: 'old' });
    assert.equal(seen.length, 1);
  } finally {
    globalThis.fetch = before.fetch;
    if (before.base === undefined) delete process.env.PHCMS_API_BASE_URL; else process.env.PHCMS_API_BASE_URL = before.base;
  }
});
