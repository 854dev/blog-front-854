import type { Metadata } from 'next';
import Link from 'next/link';
import { Header } from './components/header';
import { Icon } from './components/icons';
import { site, isPreview } from '../lib/site';
import { getNav } from './nav';
import './styles/tokens.css';
import './styles/typography.css';
import './style.css';
import './styles/article.css';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name} — 만드는 사람의 기록`, template: `%s | ${site.name}` },
  description: site.description,
  openGraph: { type: 'website', locale: 'ko_KR', siteName: site.name, title: `${site.name} — 만드는 사람의 기록`, description: site.description },
  twitter: { card: 'summary' },
  ...(isPreview ? { robots: { index: false, follow: false } } : {}),
};

const themeScript = `(function(){var t;try{t=localStorage.getItem('854-theme')}catch(e){}document.documentElement.dataset.theme=t==='light'||t==='dark'?t:matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'})()`;

export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  const nav = await getNav();
  return <html lang="ko" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body>
    <a className="skip-link" href="#main">본문으로 건너뛰기</a>
    <Header items={nav} />
    <main id="main">{children}</main>
    <footer className="site-footer"><div><Link className="footer-logo" href="/">854sw<span>.</span></Link><p>천천히, 꾸준히. 만들고 기록하는 공간.</p></div>
      <div className="footer-right"><Link href="/about">이 공간에 대하여 <span aria-hidden="true">↗</span></Link><a href="/rss.xml" aria-label="RSS 피드"><Icon name="rss" /></a><span className="copyright">© {new Date().getFullYear()} {site.author}</span></div>
    </footer>
  </body></html>;
}
