import Link from 'next/link';
import { listContents, topicNotes, topicSettings } from '../../lib/admin-cms';
import { requireAdmin } from './auth';
import { TopicForm } from './forms';
import { formatDate, Notice, StatusBadge, StatusButtons } from './ui';

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireAdmin();
  const [topics, posts, params] = await Promise.all([listContents('topic'), listContents('post'), searchParams]);
  const counts = new Map<string, number>();
  for (const post of posts) if (post.parent) counts.set(post.parent.uid, (counts.get(post.parent.uid) ?? 0) + 1);
  const topicTitle = new Map(topics.map(topic => [topic.uid, topic.title]));
  const notes = topicNotes(topics, posts);
  return <>
    <Notice saved={params.saved} error={params.error} />
    <div className="admin-card">
      <div className="admin-heading"><h1>글<span className="section-dot">.</span></h1><Link className="admin-button" href="/admin/posts/new">새 글</Link></div>
      {posts.length === 0 ? <p className="admin-empty">아직 글이 없습니다.</p> :
        <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>제목</th><th>토픽</th><th>상태</th><th>발행일</th><th><span className="sr-only">동작</span></th></tr></thead>
          <tbody>{posts.map(post => <tr key={post.uid}>
            <td><Link href={`/admin/posts/${encodeURIComponent(post.uid)}`}>{post.title}</Link><small>{post.slug}</small></td>
            <td>{post.parent ? topicTitle.get(post.parent.uid) ?? post.parent.slug : '—'}</td>
            <td><StatusBadge status={post.status} /></td>
            <td>{formatDate(post.published_at)}</td>
            <td><StatusButtons item={post} /></td>
          </tr>)}</tbody>
        </table></div>}
    </div>
    <div className="admin-card">
      <div className="admin-heading"><h2>토픽<span className="section-dot">.</span></h2></div>
      <p className="admin-help">글은 발행된 토픽 아래에 있어야 공개됩니다. 목록(list) 토픽은 /slug에서 글 목록을, 한 페이지(single) 토픽은 글 하나의 본문을 보여 줍니다.</p>
      {notes.nav && <p className="admin-alert" role="status">{notes.nav}</p>}
      {topics.length > 0 && <div className="admin-table-wrap"><table className="admin-table">
        <thead><tr><th>순서</th><th>이름</th><th>slug</th><th>방식</th><th>메뉴</th><th>상태</th><th>글</th><th><span className="sr-only">동작</span></th></tr></thead>
        <tbody>{topics.map(topic => { const settings = topicSettings(topic.detail?.attributes); return <tr key={topic.uid}>
          <td>{topic.sort_order ?? 0}</td>
          <td><Link href={`/admin/topics/${encodeURIComponent(topic.uid)}`}>{topic.title}</Link>{notes.byTopic.get(topic.uid) && <small className="admin-warn">{notes.byTopic.get(topic.uid)}</small>}</td><td><code>{topic.slug}</code></td>
          <td>{settings.displayMode === 'single' ? '한 페이지' : '목록'}</td><td>{settings.showInNav ? settings.navLabel ?? '표시' : '—'}</td><td><StatusBadge status={topic.status} /></td>
          <td>{counts.get(topic.uid) ?? 0}</td><td><StatusButtons item={topic} /></td>
        </tr>; })}</tbody>
      </table></div>}
      <TopicForm />
    </div>
  </>;
}
