import { redirect } from 'next/navigation';
import { isAdmin } from '../auth';
import { LoginForm } from '../forms';

export default async function AdminLogin() {
  if (await isAdmin()) redirect('/admin');
  return <div className="admin-card admin-narrow">
    <h1>관리자 로그인<span className="section-dot">.</span></h1>
    <LoginForm />
  </div>;
}
