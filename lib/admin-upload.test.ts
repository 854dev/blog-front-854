import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AuthError } from './admin-session.ts';
import { IMAGE_TYPES, MAX_IMAGE_BYTES, imageInputError, matchesImageSignature, sameOrigin } from './admin-upload.ts';
import { proxyImageUpload } from './admin-upload-server.ts';
const mutableEnv: Record<string, string | undefined> = process.env;
const png = new Uint8Array([137,80,78,71,13,10,26,10]);
function request(body: Uint8Array<ArrayBuffer> = png, mime = 'image/png', origin = 'https://blog.example') {
  return new Request('https://blog.example/admin/api/media/upload', { method: 'POST', headers: { origin, 'content-type': mime }, body });
}

test('image rules reject empty/oversized/disallowed inputs and MIME-signature mismatches', () => {
  assert.ok(imageInputError(0, 'image/png'));
  assert.ok(imageInputError(MAX_IMAGE_BYTES + 1, 'image/png'));
  assert.equal(imageInputError(MAX_IMAGE_BYTES, 'image/png'), null);
  assert.ok(imageInputError(100, 'image/svg+xml'));
  assert.equal(IMAGE_TYPES.length, 4);
  assert.equal(matchesImageSignature(png, 'image/png'), true);
  assert.equal(matchesImageSignature(png, 'image/jpeg'), false);
  assert.equal(matchesImageSignature(new Uint8Array([255,216,255,224]), 'image/jpeg'), true);
  assert.equal(matchesImageSignature(new TextEncoder().encode('GIF89a'), 'image/gif'), true);
  assert.equal(matchesImageSignature(new TextEncoder().encode('RIFF0000WEBP'), 'image/webp'), true);
});

test('proxy rejects CSRF, invalid sessions, bad signatures and chunked oversized requests before issuing tickets', async () => {
  const before = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => { calls++; throw new Error('unexpected network'); };
  try {
    assert.equal((await proxyImageUpload(request(png, 'image/png', 'https://evil.example'), async () => { throw new Error('auth should not run'); })).status, 403);
    const noOrigin = request(); noOrigin.headers.delete('origin');
    assert.equal((await proxyImageUpload(noOrigin, async () => 'a')).status, 403);
    assert.equal((await proxyImageUpload(request(), async () => { throw new AuthError(401); })).status, 401);
    assert.equal((await proxyImageUpload(request(png, 'image/jpeg'), async () => 'a')).status, 415);
    assert.equal((await proxyImageUpload(request(new Uint8Array()), async () => 'a')).status, 400);
    const large = request(new Uint8Array(MAX_IMAGE_BYTES + 1));
    assert.equal((await proxyImageUpload(large, async () => 'a')).status, 413);
    const stream = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array(MAX_IMAGE_BYTES)); controller.enqueue(new Uint8Array(1)); controller.close(); } });
    const chunked = new Request('https://blog.example/admin/api/media/upload', { method: 'POST', headers: { origin: 'https://blog.example', 'content-type': 'image/png' }, body: stream, duplex: 'half' } as RequestInit);
    assert.equal((await proxyImageUpload(chunked, async () => 'a')).status, 413);
    assert.equal(calls, 0);
  } finally { globalThis.fetch = before; }
});

test('proxy PUTs only the CMS ticket URL and returns UID/public URL only after PUT succeeds', async () => {
  const before = { fetch: globalThis.fetch, base: process.env.PHCMS_API_BASE_URL, mode: mutableEnv.NODE_ENV };
  process.env.PHCMS_API_BASE_URL = 'https://cms.example/api/v2';
  const seen: string[] = [];
  let putStatus = 200;
  let ticketUrl = 'https://storage.example/file?signature=private';
  try {
    globalThis.fetch = async (url, init) => {
      seen.push(String(url));
      if (String(url).endsWith('/media/upload-tickets')) {
        assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer jwt');
        assert.deepEqual(JSON.parse(String(init?.body)), [{ filename: 'blog-image.png', contentType: 'image/png', fileSize: png.length }]);
        return Response.json([{ mediaUid: 'med_1', uploadUrl: ticketUrl, expiresAt: 9999999999 }], { status: 201 });
      }
      if (String(url) === ticketUrl) {
        assert.equal(init?.method, 'PUT'); assert.equal(init?.redirect, 'error');
        assert.equal(new Headers(init?.headers).get('content-type'), 'image/png');
        assert.equal(new Headers(init?.headers).has('authorization'), false, 'no JWT to storage');
        assert.deepEqual(init?.body, png);
        return new Response(null, { status: putStatus });
      }
      return Response.json({ uid: 'med_1', url: 'https://cdn.example/image.png' });
    };
    assert.deepEqual(await (await proxyImageUpload(request(), async () => 'jwt')).json(), { mediaUid: 'med_1', url: 'https://cdn.example/image.png' });
    putStatus = 403; seen.length = 0;
    const failed = await proxyImageUpload(request(), async () => 'jwt');
    assert.equal(failed.status, 502);
    assert.equal(seen.length, 2, 'failed PUT never reports an attached media result');
    assert.equal(JSON.stringify(await failed.json()).includes('signature'), false);
    mutableEnv.NODE_ENV = 'production';
    ticketUrl = 'http://127.0.0.1/private'; seen.length = 0;
    assert.equal((await proxyImageUpload(request(), async () => 'jwt')).status, 502);
    assert.equal(seen.length, 1, 'non-HTTPS ticket destination is rejected in production');
    mutableEnv.NODE_ENV = 'development'; putStatus = 200; seen.length = 0;
    assert.equal((await proxyImageUpload(request(), async () => 'jwt')).status, 200);
    assert.equal(seen.length, 3, 'development permits the HTTP ticket URL');
  } finally {
    globalThis.fetch = before.fetch;
    if (before.mode === undefined) delete mutableEnv.NODE_ENV; else mutableEnv.NODE_ENV = before.mode;
    if (before.base === undefined) delete process.env.PHCMS_API_BASE_URL; else process.env.PHCMS_API_BASE_URL = before.base;
  }
});

test('same-origin checks use the external forwarded host behind reverse proxies', () => {
  const proxied = (headers: Record<string, string>) => new Request('http://127.0.0.1:3000/admin/api/media/upload', {
    method: 'POST', headers: { origin: 'https://854sw.kr', host: 'internal:3000', ...headers },
  });
  assert.equal(sameOrigin(proxied({ 'x-forwarded-host': '854sw.kr' })), true);
  assert.equal(sameOrigin(proxied({ host: '854sw.kr' })), true);
  assert.equal(sameOrigin(proxied({ 'x-forwarded-host': 'preview.example', origin: 'https://preview.example' })), true);
  assert.equal(sameOrigin(proxied({ 'x-forwarded-host': '854sw.kr', origin: 'https://evil.example' })), false);
  assert.equal(sameOrigin(proxied({ 'x-forwarded-host': '854sw.kr', origin: 'null' })), false);
  assert.equal(sameOrigin(proxied({ 'x-forwarded-host': '854sw.kr', 'sec-fetch-site': 'cross-site' })), false);
  assert.equal(sameOrigin(proxied({ 'x-forwarded-host': '854sw.kr,evil.example' })), false);
  assert.equal(sameOrigin(proxied({ 'x-forwarded-host': 'evil.example', host: '854sw.kr' })), false, 'forwarded host has priority');
  assert.equal(sameOrigin(proxied({ 'x-forwarded-host': '854sw.kr:8443', origin: 'https://854sw.kr:8443' })), true);
});
