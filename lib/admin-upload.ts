// Shared size/MIME rules are client-safe. No authentication or server configuration here.
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'] as const;
export function imageInputError(size: number, mime: string): string | null {
  if (!Number.isInteger(size) || size <= 0) return '빈 파일은 업로드할 수 없습니다.';
  if (size > MAX_IMAGE_BYTES) return '이미지는 4MB 이하만 업로드할 수 있습니다.';
  if (!(IMAGE_TYPES as readonly string[]).includes(mime)) return 'JPEG, PNG, WebP, GIF 이미지만 업로드할 수 있습니다.';
  return null;
}
export function matchesImageSignature(bytes: Uint8Array, mime: string): boolean {
  const starts = (prefix: number[]) => prefix.every((value, i) => bytes[i] === value);
  if (mime === 'image/jpeg') return bytes.length >= 4 && starts([0xff, 0xd8, 0xff]);
  if (mime === 'image/png') return bytes.length >= 8 && starts([137, 80, 78, 71, 13, 10, 26, 10]);
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (mime === 'image/gif') return bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(ascii(0, 6));
  if (mime === 'image/webp') return bytes.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
  return false;
}
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin || request.headers.get('sec-fetch-site') === 'cross-site') return false;
  try {
    const source = new URL(origin);
    if (!['http:', 'https:'].includes(source.protocol) || source.origin !== origin) return false;
    // The public host can differ from request.url behind a trusted reverse proxy.
    // Deployment must replace forwarded-host headers rather than accept arbitrary client values.
    const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? new URL(request.url).host;
    if (host.includes(',')) return false;
    const target = new URL(`https://${host}`);
    if (target.host !== host.toLowerCase()) return false; // Reject lists, paths, credentials and malformed hosts.
    return source.host === target.host;
  } catch { return false; }
}
