import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { loadSite, postsOfTopic, RESERVED_TOPIC_SLUGS, topicBySlug, topicHref, TOPIC_SLUG } from '../../lib/phcms';
import { isPreview } from '../../lib/site';
import { PostBrowser } from '../posts/post-browser';
import { loadSinglePage, singleMetadata, SingleTopicView } from '../components/single-topic';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ topic: string }>; searchParams: Promise<{ tag?: string }> };

// This segment catches every unknown top-level path: reject anything that cannot be a topic before asking the CMS.
async function load(slug: string) {
  if (!TOPIC_SLUG.test(slug) || RESERVED_TOPIC_SLUGS.has(slug)) return null;
  const site = await loadSite();
  const topic = topicBySlug(site, slug);
  if (!topic) return null;
  if (topic.settings.displayMode === 'single') {
    const single = await loadSinglePage(slug);
    return single ? { mode: 'single' as const, single } : null;
  }
  return { mode: 'list' as const, topic, posts: postsOfTopic(site, topic) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await load((await params).topic);
  if (!page) return { title: '페이지를 찾을 수 없습니다', robots: { index: false } };
  if (page.mode === 'single') return singleMetadata(page.single);
  return { title: page.topic.title, description: page.topic.summary ?? undefined, alternates: { canonical: topicHref(page.topic) } };
}

export default async function TopicPage({ params, searchParams }: Props) {
  const [{ topic: slug }, query] = await Promise.all([params, searchParams]);
  const page = await load(slug);
  if (!page) notFound();
  if (page.mode === 'single') return <SingleTopicView {...page.single} />;
  const summaries = page.posts.map(({ detail, ...post }) => post);
  return <section className="section-page"><header className="page-intro"><p className="eyebrow">TOPIC</p><h1>{page.topic.title}<span className="section-dot">.</span></h1>{page.topic.summary && <p className="lead">{page.topic.summary}</p>}</header>
    {isPreview && <p className="preview-note">DESIGN PREVIEW <span>디자인 확인을 위한 예시 글입니다.</span></p>}
    <PostBrowser posts={summaries} initialTag={query.tag} focusSearch={false} />
  </section>;
}
