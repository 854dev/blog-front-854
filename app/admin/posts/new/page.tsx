import Link from 'next/link';
import { listContents } from '../../../../lib/admin-cms';
import { requireAdmin } from '../../auth';
import { PostForm } from '../../post-form';

export default async function NewPost() {
  await requireAdmin();
  const topics = await listContents('topic');
  return <div className="admin-card">
    <div className="admin-heading"><h1>새 글<span className="section-dot">.</span></h1><Link className="admin-link" href="/admin">← 목록</Link></div>
    {topics.length === 0 ? <p className="admin-empty">먼저 <Link href="/admin">목록</Link>에서 토픽을 만들어 주세요.</p> : <PostForm topics={topics} />}
  </div>;
}
