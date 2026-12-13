import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getContent, listContents, topicNotes, topicSettings } from '../../../../lib/admin-cms';
import { removeTopic } from '../../actions';
import { requireAdmin } from '../../auth';
import { ConfirmButton, TopicForm } from '../../forms';
import { formatDate, Notice, StatusBadge } from '../../ui';

export default async function EditTopic({ params, searchParams }: { params: Promise<{ uid: string }>; searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const [{ uid }, query] = await Promise.all([params, searchParams]);
  const [topic, posts] = await Promise.all([getContent(uid), listContents('post')]);
  if (!topic || topic.type !== 'topic') notFound();
  const children = posts.filter(post => post.parent?.uid === topic.uid);
  const note = topicNotes([topic], posts).byTopic.get(topic.uid);
  const settings = topicSettings(topic.detail?.attributes);
  return <>
    <Notice saved={query.saved} error={query.error} />
    <div className="admin-card">
      <div className="admin-heading"><h1>토픽 수정<span className="section-dot">.</span></h1><Link className="admin-link" href="/admin">← 목록</Link></div>
      <dl className="admin-meta">
        <div><dt>상태</dt><dd><StatusBadge status={topic.status} /></dd></div>
        <div><dt>글</dt><dd>{children.length}</dd></div>
        <div><dt>수정일</dt><dd>{formatDate(topic.updated_at)}</dd></div>
        {topic.status === 'published' && topic.slug && <div><dt>공개 주소</dt><dd><Link href={`/${topic.slug}`}>/{topic.slug}</Link></dd></div>}
      </dl>
      {note && <p className="admin-alert" role="status">{note}</p>}
      {settings.displayMode === 'single' && <p className="admin-help">한 페이지 토픽의 글은 /posts 목록·검색·RSS에 나오지 않고 /{topic.slug}에서 본문으로 보입니다. slug가 about·projects면 해당 정적 페이지를 대신합니다.</p>}
      <p className="admin-help">토픽을 비공개·임시저장으로 바꾸면 그 아래 글도 공개 화면과 PH-CMS 공개 API에서 보이지 않습니다.</p>
      <TopicForm topic={topic} />
    </div>
    <form action={removeTopic} className="admin-card admin-danger">
      <input type="hidden" name="uid" value={topic.uid} />
      <p>{children.length ? `글 ${children.length}개가 있어 삭제할 수 없습니다. 글을 먼저 옮기거나 삭제해 주세요.` : '글이 없는 토픽만 삭제할 수 있습니다.'}</p>
      {children.length === 0 && <ConfirmButton message={`'${topic.title}' 토픽을 삭제할까요?`}>삭제</ConfirmButton>}
    </form>
  </>;
}
