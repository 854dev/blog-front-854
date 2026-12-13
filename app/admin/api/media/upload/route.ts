import { adminAccess } from '../../../auth';
import { proxyImageUpload } from '../../../../../lib/admin-upload-server';
export const runtime = 'nodejs';
export async function POST(request: Request): Promise<Response> {
  return proxyImageUpload(request, () => adminAccess(true, false));
}
