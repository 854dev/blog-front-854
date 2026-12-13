import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, listContents, topicSettings } from '../../../../lib/admin-cms';
import { hasBlocks, textToBlockDocument } from '../../../../lib/blocks';
import { resolveMedia } from '../../../../lib/phcms';
import type { ContentBlockDocument } from '../../../../lib/content-block.schema';
import { removePost } from '../../actions';
import { requireAdmin } from '../../auth';
import { ConfirmButton } from '../../forms';
import { PostForm } from '../../post-form';
import { formatDate, Notice, StatusBadge } from '../../ui';

export default async function EditPost({ params, searchParams }: { params: Promise<{ uid: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const [{ uid }, query] = await Promise.all([params, searchParams]);
  const [post, topics] = await Promise.all([getContent(uid), listContents('topic')]);
  if (!post || post.type !== 'post') notFound();
  // Legacy text-only posts open in the editor as paragraphs; saving stores them as blocks (text stays in sync).
  const blocks = hasBlocks(post.detail?.content_blocks) ? post.detail!.content_blocks as ContentBlockDocument : textToBlockDocument(post.detail?.text) as ContentBlockDocument | undefined;
  const media = await resolveMedia(post);
  const topic = topics.find(item => item.uid === post.parent?.uid);
  const publicPath = topic && topicSettings(topic.detail?.attributes).displayMode === 'single' ? `/${topic.slug}` : `/posts/${post.slug}`;
  return <>
    <Notice saved={query.saved} error={query.error} />
    <div className="admin-card">
      <div className="admin-heading"><h1>글 수정<span className="section-dot">.</span></h1><Link className="admin-link" href="/admin">← 목록</Link></div>
      <dl className="admin-meta">
        <div><dt>상태</dt><dd><StatusBadge status={post.status} /></dd></div>
        <div><dt>발행일</dt><dd>{formatDate(post.published_at)} <small>처음 발행할 때 PH-CMS가 정합니다</small></dd></div>
        <div><dt>수정일</dt><dd>{formatDate(post.updated_at)}</dd></div>
        {post.status === 'published' && post.slug && <div><dt>공개 주소</dt><dd><Link href={publicPath}>{publicPath}</Link></dd></div>}
      </dl>
      <PostForm post={post} topics={topics} initialBlocks={blocks} media={media} />
    </div>
    <form action={removePost} className="admin-card admin-danger">
      <input type="hidden" name="uid" value={post.uid} />
      <p>글을 삭제하면 블로그에서 바로 사라집니다.</p>
      <ConfirmButton message={`'${post.title}' 글을 삭제할까요?`}>삭제</ConfirmButton>
    </form>
  </>;
}
