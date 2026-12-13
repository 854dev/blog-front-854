import { redirect } from 'next/navigation';
import { adminConfig } from '../../../lib/admin-session';
import { isAdmin } from '../auth';
import { LoginForm } from '../forms';

export default async function AdminLogin() {
  if (await isAdmin()) redirect('/admin');
  return <div className="admin-card admin-narrow">
    <h1>관리자 로그인<span className="section-dot">.</span></h1>
    {adminConfig() ? <LoginForm /> : <p className="admin-alert" role="alert">관리자 설정(ADMIN_PASSWORD, ADMIN_SESSION_SECRET)이 없어 로그인할 수 없습니다.</p>}
  </div>;
}
