'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon } from './icons';
import type { NavItem } from '../../lib/phcms';

// Exact path or a sub-path: '/post' must not light up '/posts'.
const isCurrent = (pathname: string, href: string) => href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

export function Header({ items }: { items: NavItem[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<string | undefined>();
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    setTheme(document.documentElement.dataset.theme);
    const followSystem = () => {
      let saved: string | null = null;
      try { saved = localStorage.getItem('854-theme'); } catch {}
      if (saved === 'dark' || saved === 'light') return;
      const next = media.matches ? 'dark' : 'light';
      document.documentElement.dataset.theme = next;
      setTheme(next);
    };
    media.addEventListener('change', followSystem);
    return () => media.removeEventListener('change', followSystem);
  }, []);
  function toggleTheme() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    setTheme(next);
    try { localStorage.setItem('854-theme', next); } catch {}
  }
  return <header className="site-header">
    <Link className="logo" href="/" aria-label="854sw 홈" onClick={() => setOpen(false)}>854sw<span>.</span></Link>
    <nav id="main-navigation" className={open ? 'navigation is-open' : 'navigation'} aria-label="주 메뉴" onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); document.getElementById('menu-toggle')?.focus(); } }}>
      {items.map(({ href, label }) => <Link key={href} href={href} onClick={() => setOpen(false)} aria-current={isCurrent(pathname, href) ? 'page' : undefined}>{label}</Link>)}
    </nav>
    <div className="header-actions">
      <Link href="/posts?search=1" className="icon-button" aria-label="글 검색" onClick={() => setOpen(false)}><Icon name="search" /></Link>
      <span className="action-divider" />
      <button type="button" className="icon-button theme-toggle" onClick={toggleTheme} aria-label={theme === 'dark' ? '라이트 테마로 전환' : '다크 테마로 전환'}><Icon name="sun" className="sun-icon" /><Icon name="moon" className="moon-icon" /></button>
      <button id="menu-toggle" className="icon-button menu-toggle" aria-label={open ? '메뉴 닫기' : '메뉴 열기'} aria-expanded={open} aria-controls="main-navigation" onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} /></button>
    </div>
  </header>;
}
