import type { Metadata } from 'next';
import Link from 'next/link';
import { listedPosts, loadSite } from '../lib/phcms';
import { isPreview } from '../lib/site';
import { PostList } from './post-list';
import { Landscape } from './components/landscape';
import { Workspace } from './components/workspace';
import { Icon } from './components/icons';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { alternates: { canonical: '/' } };

export default async function Home() {
  const result = await loadSite().then(site => ({ posts: listedPosts(site), failed: false })).catch(() => ({ posts: [], failed: true }));
  return <>
    <section className="hero" aria-labelledby="hero-title"><Landscape /><div className="hero-inner">
      <div className="hero-copy"><p className="eyebrow"><span className="tiny-line" /> A DEVELOPER’S NOTEBOOK</p>
        <h1 id="hero-title">만들고, 배우고,<br /><span className="written-word">기록합니다.<svg viewBox="0 0 300 12" preserveAspectRatio="none" aria-hidden="true"><path d="M3 8Q132 1 295 6M29 11Q154 5 266 9" /></svg></span></h1>
        <p className="hero-description">안녕하세요, 개발자 안상봉입니다.<br />코드를 쓰고 문제를 풀며 발견한 것들을<br className="desktop-break" /> 이곳에 차곡차곡 남깁니다.</p>
        <Link className="text-link" href="/posts">기록 둘러보기 <Icon name="arrow" /></Link>
      </div><Workspace />
    </div></section>
    <section className="writing-section" aria-labelledby="recent"><div className="section-heading"><div><p className="eyebrow">THOUGHTS, NOTES & LITTLE DISCOVERIES</p><h2 id="recent">최근의 기록<span className="section-dot">.</span></h2></div><Link className="subtle-link" href="/posts">모든 글 <Icon name="arrow" /></Link></div>
      {isPreview && <p className="preview-note">DESIGN PREVIEW <span>아래 글은 디자인 확인을 위한 예시입니다.</span></p>}
      {result.failed ? <div className="empty-state"><p>지금은 글을 불러올 수 없습니다.</p><p className="muted">잠시 후 다시 방문해 주세요.</p><Link className="text-link" href="/posts">글 목록에서 다시 시도 <Icon name="arrow" /></Link></div> : <PostList posts={result.posts.slice(0, 4)} />}
    </section>
    <aside className="home-note"><span className="note-mark" aria-hidden="true">✳</span><div><h2>완성된 답보다, 만들어 가는 과정.</h2><p>작은 시도와 시행착오도 오래 남을 기록이 된다고 믿습니다.</p></div><Link href="/about" className="icon-button" aria-label="개발자 소개 보기"><Icon name="arrow" /></Link></aside>
  </>;
}
