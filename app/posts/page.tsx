import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { listedPosts, loadSite, postsOfTopic, topicBySlug } from '../../lib/phcms';
import { isPreview } from '../../lib/site';
import { loadSinglePage, SingleTopicView } from '../components/single-topic';
import { PostBrowser } from './post-browser';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: '기록', description: '개발과 학습, 작은 발견을 담은 기록.', alternates: { canonical: '/posts' } };
export default async function Posts({ searchParams }: { searchParams: Promise<{ search?: string; topic?: string; tag?: string }> }) {
  const [site, params] = await Promise.all([loadSite(), searchParams]);
  const owned = params.search === '1' ? null : topicBySlug(site, 'posts');
  if (owned?.settings.displayMode === 'single') {
    const page = await loadSinglePage('posts');
    if (!page) notFound();
    return <SingleTopicView {...page} />;
  }
  const summaries = (owned ? postsOfTopic(site, owned) : listedPosts(site)).map(({ detail, ...post }) => post);
  const topics = owned ? [] : site.topics.filter(topic => topic.settings.displayMode === 'list').map(({ slug, title }) => ({ slug, title }));
  const heading = owned ? owned.title : '쌓이는 기록';
  const lead = owned?.summary ?? null;
  return <section className="section-page"><header className="page-intro"><p className="eyebrow">{owned ? owned.slug.toUpperCase() : 'THE NOTEBOOK'}</p><h1>{heading}<span className="section-dot">.</span></h1>{lead ? <p className="lead">{lead}</p> : <p className="lead">개발하며 배운 것, 만들며 생각한 것.<br />작은 발견을 오래 기억하기 위해 씁니다.</p>}</header>
    {isPreview && <p className="preview-note">DESIGN PREVIEW <span>디자인 확인을 위한 예시 글입니다.</span></p>}
    <PostBrowser posts={summaries} topics={topics} initialTopic={owned ? undefined : params.topic} initialTag={params.tag} focusSearch={params.search === '1'} />
  </section>;
}
