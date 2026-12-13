import type { Metadata } from 'next';
import { getPostDetail, loadSite, pickSingle, postsOfTopic, topicBySlug, topicHref, type Post, type Topic } from '../../lib/phcms';
import { isPreview } from '../../lib/site';
import { ArticleBody } from './article-body';

export type SinglePage = { topic: Topic; post: Post };

/** A published single topic's page content, or null (no such topic, list mode, or no published post). */
export async function loadSinglePage(slug: string): Promise<SinglePage | null> {
  const site = await loadSite();
  const topic = topicBySlug(site, slug);
  if (!topic || topic.settings.displayMode !== 'single') return null;
  const picked = pickSingle(postsOfTopic(site, topic));
  const post = picked && await getPostDetail(picked.uid);
  return post ? { topic, post } : null;
}

export function singleMetadata({ topic, post }: SinglePage): Metadata {
  const description = post.summary ?? topic.summary ?? undefined;
  return { title: topic.settings.navLabel ?? topic.title, description, alternates: { canonical: topicHref(topic) },
    openGraph: { type: 'article', title: post.title, description } };
}

export function SingleTopicView({ topic, post }: SinglePage) {
  return <article className="section-page article single-topic">
    <header className="article-header"><p className="eyebrow">{topic.title}</p><h1>{post.title}<span className="section-dot">.</span></h1>
      {post.summary && <p className="lead">{post.summary}</p>}
      {isPreview && <p className="preview-note">DESIGN PREVIEW <span>실제 발행된 글이 아닌 디자인 미리보기입니다.</span></p>}
    </header>
    <ArticleBody post={post} />
  </article>;
}
