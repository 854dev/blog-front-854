import Link from 'next/link';
import type { Post } from '../lib/phcms';
import { Icon } from './components/icons';

export function PostList({ posts }: { posts: Post[] }) {
  if (!posts.length) return <div className="empty-state"><span className="empty-symbol" aria-hidden="true">—</span><p>아직 이곳에 남긴 기록이 없습니다.</p><p className="muted">새로운 글이 차곡차곡 쌓일 예정입니다.</p></div>;
  return <ul className="post-list">{posts.map(post => <li key={post.uid}>
    <Link href={`/posts/${encodeURIComponent(post.slug)}`} className="post-row">
      <time dateTime={post.published_at ?? undefined}>{post.published_at ? new Date(post.published_at).toLocaleDateString('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul' }).split('/').reverse().join('.') : '날짜 미정'}</time>
      <div className="post-content"><h3>{post.title}</h3>{post.summary && <p>{post.summary}</p>}<span className="category">{post.parent?.slug ?? '기록'}</span></div>
      <Icon name="arrow" className="row-arrow" />
    </Link>
  </li>)}</ul>;
}
