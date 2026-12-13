import type { Metadata } from 'next';
import Link from 'next/link';
import { isAdmin } from './auth';
import { logout } from './actions';
import './admin.css';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '관리', robots: { index: false, follow: false } };

export default async function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const signedIn = await isAdmin();
  return <section className="admin">
    <header className="admin-bar">
      <p className="eyebrow">854SW ADMIN</p>
      {signedIn && <nav aria-label="관리 메뉴">
        <Link href="/admin">목록</Link>
        <Link href="/admin/posts/new">새 글</Link>
        <form action={logout}><button type="submit">로그아웃</button></form>
      </nav>}
    </header>
    {children}
  </section>;
}
