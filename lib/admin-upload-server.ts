import { AuthError, cmsFetch } from './admin-session.ts';
import { imageInputError, matchesImageSignature, MAX_IMAGE_BYTES, sameOrigin } from './admin-upload.ts';

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
async function readBounded(request: Request): Promise<Uint8Array<ArrayBuffer>> {
  if (!request.body) throw new Error('empty');
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_IMAGE_BYTES) { await reader.cancel(); throw new Error('large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of chunks) { bytes.set(part, offset); offset += part.length; }
  return bytes;
}
// The caller provides the current request's JWT; URLs from the client are never accepted.
export async function proxyImageUpload(request: Request, authenticate: () => Promise<string>): Promise<Response> {
  if (!sameOrigin(request)) return json({ error: '같은 사이트에서만 업로드할 수 있습니다.' }, 403);
  try {
    const access = await authenticate();
    const declared = request.headers.get('content-length');
    if (declared && Number(declared) > MAX_IMAGE_BYTES) return json({ error: '이미지는 4MB 이하만 업로드할 수 있습니다.' }, 413);
    const mime = request.headers.get('content-type') ?? '';
    const typeError = imageInputError(1, mime);
    if (typeError) return json({ error: typeError }, 415);
    let bytes: Uint8Array<ArrayBuffer>;
    try { bytes = await readBounded(request); } catch { return json({ error: '파일을 읽지 못했거나 4MB를 초과했습니다.' }, 413); }
    const inputError = imageInputError(bytes.length, mime);
    if (inputError) return json({ error: inputError }, 400);
    if (!matchesImageSignature(bytes, mime)) return json({ error: '파일 내용이 선택한 이미지 형식과 일치하지 않습니다.' }, 415);
    const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' }[mime]!;
    const response = await cmsFetch('media/upload-tickets', {
      method: 'POST', headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' },
      body: JSON.stringify([{ filename: `blog-image.${extension}`, contentType: mime, fileSize: bytes.length }]),
    });
    if (!response.ok) return json({ error: '업로드 승인을 받지 못했습니다. 로그인 상태를 확인해 주세요.' }, response.status === 401 || response.status === 403 ? response.status : 502);
    const tickets = await response.json();
    const ticket = Array.isArray(tickets) ? tickets[0] : null;
    if (!ticket || typeof ticket.mediaUid !== 'string' || !ticket.mediaUid || typeof ticket.uploadUrl !== 'string') throw new Error('Invalid ticket');
    // Trust the configured CMS, never a caller-provided destination. Do not follow a PUT redirect.
    const destination = new URL(ticket.uploadUrl);
    const allowedProtocol = destination.protocol === 'https:' || (process.env.NODE_ENV === 'development' && destination.protocol === 'http:');
    if (!allowedProtocol || destination.username || destination.password) throw new Error('Invalid upload destination');
    const uploaded = await fetch(destination, {
      method: 'PUT', headers: { 'content-type': mime }, body: bytes, redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    if (!uploaded.ok) return json({ error: '이미지 전송에 실패했습니다. 다시 시도해 주세요.' }, 502);
    const metadata = await cmsFetch(`media/${encodeURIComponent(ticket.mediaUid)}`, { headers: { authorization: `Bearer ${access}` } });
    if (!metadata.ok) throw new Error('Media lookup failed');
    const media = await metadata.json();
    const url = new URL(media.url);
    if (!['https:', 'http:'].includes(url.protocol) || media.uid !== ticket.mediaUid) throw new Error('Invalid media response');
    return json({ mediaUid: ticket.mediaUid, url: url.href });
  } catch (error) {
    if (error instanceof AuthError) return json({ error: '관리자 로그인이 필요합니다.' }, 401);
    // Never log tickets, credentials, URLs with signatures, or upstream bodies.
    return json({ error: '이미지를 업로드하지 못했습니다. 잠시 후 다시 시도해 주세요.' }, 502);
  }
}
