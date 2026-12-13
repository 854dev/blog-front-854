import type { Metadata } from 'next';
import { listedPosts, loadSite } from '../../lib/phcms';
import { isPreview } from '../../lib/site';
import { PostBrowser } from './post-browser';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '기록', description: '개발과 학습, 작은 발견을 담은 기록.', alternates: { canonical: '/posts' } };
export default async function Posts({ searchParams }: { searchParams: Promise<{ search?: string; topic?: string; tag?: string }> }) {
  const [site, params] = await Promise.all([loadSite(), searchParams]);
  const summaries = listedPosts(site).map(({ detail, ...post }) => post);
  const topics = site.topics.filter(topic => topic.settings.displayMode === 'list').map(({ slug, title }) => ({ slug, title }));
  return <section className="section-page"><header className="page-intro"><p className="eyebrow">THE NOTEBOOK</p><h1>쌓이는 기록<span className="section-dot">.</span></h1><p className="lead">개발하며 배운 것, 만들며 생각한 것.<br />작은 발견을 오래 기억하기 위해 씁니다.</p></header>
    {isPreview && <p className="preview-note">DESIGN PREVIEW <span>디자인 확인을 위한 예시 글입니다.</span></p>}
    <PostBrowser posts={summaries} topics={topics} initialTopic={params.topic} initialTag={params.tag} focusSearch={params.search === '1'} />
  </section>;
}
