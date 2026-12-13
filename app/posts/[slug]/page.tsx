import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { getPost, loadSite, resolveMedia, topicBySlug, topicHref, type Post } from '../../../lib/phcms';
import { blocksToPlainText, blocksToTree, hasBlocks } from '../../../lib/blocks';
import { ArticleBody } from '../../components/article-body';
import { site, isPreview } from '../../../lib/site';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ slug: string }> };

function postDescription(post: Post): string | undefined {
  const summary = post.summary?.trim();
  if (summary) return summary;
  const raw = hasBlocks(post.detail?.content_blocks)
    ? blocksToPlainText(post.detail?.content_blocks)
    : (post.detail?.text ?? '');
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  if (!collapsed) return undefined;
  return collapsed.length > 155 ? `${collapsed.slice(0, 154).trimEnd()}…` : collapsed;
}

async function firstImageUrl(post: Post): Promise<string | undefined> {
  if (!hasBlocks(post.detail?.content_blocks)) return undefined;
  const media = await resolveMedia(post);
  const image = blocksToTree(post.detail?.content_blocks, media).find(node => node.kind === 'image');
  return image?.kind === 'image' ? image.src : undefined;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getPost((await params).slug);
  if (!post) return { title: '글을 찾을 수 없습니다', robots: { index: false } };
  const description = postDescription(post);
  const image = await firstImageUrl(post);
  return {
    title: post.title,
    description,
    alternates: { canonical: `/posts/${encodeURIComponent(post.slug)}` },
    openGraph: {
      type: 'article',
      title: post.title,
      description,
      publishedTime: post.published_at ?? undefined,
      ...(image ? { images: [{ url: image, alt: post.title }] } : {}),
    },
    ...(image ? { twitter: { card: 'summary_large_image', title: post.title, description, images: [image] } } : {}),
  };
}

export default async function PostPage({ params }: Props) {
  const [post, cms] = await Promise.all([getPost((await params).slug), loadSite()]);
  if (!post) notFound();
  const topic = post.parent?.slug ? topicBySlug(cms, post.parent.slug) : undefined;
  // A single topic's post lives at the topic's own address.
  if (topic?.settings.displayMode === 'single') permanentRedirect(topicHref(topic));
  const description = postDescription(post);
  const image = await firstImageUrl(post);
  const structuredData = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description,
    datePublished: post.published_at ?? undefined,
    ...(image ? { image } : {}),
    ...(post.tags?.length ? { keywords: post.tags.join(', ') } : {}),
    author: { '@type': 'Person', name: site.author },
    url: `${site.url}/posts/${encodeURIComponent(post.slug)}`,
  };
  return <article className="section-page article">
    {!isPreview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }} />}
    <Link className="back" href="/posts">← 모든 기록으로</Link>
    <header className="article-header"><p className="eyebrow">{topic ? <Link href={topicHref(topic)}>{topic.title}</Link> : 'NOTEBOOK'}</p><h1>{post.title}</h1><div className="article-meta"><span>{site.author}</span><span aria-hidden="true">·</span>{post.published_at && <time dateTime={post.published_at}>{new Date(post.published_at).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul' })}</time>}</div>
      {post.summary && <p className="lead">{post.summary}</p>}
      {isPreview && <p className="preview-note">DESIGN PREVIEW <span>실제 발행된 글이 아닌 디자인 미리보기입니다.</span></p>}
    </header>
    <ArticleBody post={post} />
    {!!post.tags?.length && <ul className="article-tags" aria-label="태그">{post.tags.map(tag => <li key={tag}><Link href={`/posts?tag=${encodeURIComponent(tag)}`}>#{tag}</Link></li>)}</ul>}
    <div className="article-end"><span>읽어 주셔서 감사합니다.</span><Link className="back" href="/posts">다른 기록 읽기 →</Link></div>
  </article>;
}
