'use client';

import { useState } from 'react';
import type { Post } from '../../lib/phcms';
import { tagCounts } from '../../lib/tags';
import { PostList } from '../post-list';
import { Icon } from '../components/icons';

type Props = {
  posts: Post[];
  focusSearch: boolean;
  /** Topic chips (on /posts). Omitted on a topic page, where every post is already in one topic. */
  topics?: { slug: string; title: string }[];
  initialTopic?: string;
  initialTag?: string;
};

// Filters live in the URL (?topic=, ?tag=) so a filtered list can be shared or reloaded.
function syncUrl(topic: string, tag: string) {
  const url = new URL(window.location.href);
  for (const [name, value] of [['topic', topic], ['tag', tag]] as const) {
    if (value) url.searchParams.set(name, value); else url.searchParams.delete(name);
  }
  url.searchParams.delete('search');
  window.history.replaceState(null, '', `${url.pathname}${url.search}`);
}

export function PostBrowser({ posts, focusSearch, topics, initialTopic = '', initialTag = '' }: Props) {
  const [query, setQuery] = useState('');
  const [topic, setTopicState] = useState(topics?.some(item => item.slug === initialTopic) ? initialTopic : '');
  const inTopic = topic ? posts.filter(post => post.topic?.slug === topic) : posts;
  const tags = tagCounts(inTopic);
  const [tag, setTagState] = useState(tags.some(item => item.tag === initialTag) ? initialTag : '');
  const visibleTopics = (topics ?? []).filter(item => posts.some(post => post.topic?.slug === item.slug));

  function setTopic(next: string) {
    // A tag that does not exist in the new topic would leave an empty list.
    const keepTag = tag && (next ? posts.filter(post => post.topic?.slug === next) : posts).some(post => post.tags?.includes(tag));
    setTopicState(next);
    if (!keepTag) setTagState('');
    syncUrl(next, keepTag ? tag : '');
  }
  function setTag(next: string) {
    setTagState(next);
    syncUrl(topic, next);
  }
  function reset() {
    setQuery('');
    setTopicState('');
    setTagState('');
    syncUrl('', '');
  }

  const needle = query.trim().toLocaleLowerCase();
  const filtered = inTopic.filter(post => (!tag || post.tags?.includes(tag)) &&
    `${post.title} ${post.summary ?? ''} ${(post.tags ?? []).join(' ')}`.toLocaleLowerCase().includes(needle));
  const filtering = !!(query || topic || tag);
  return <div className="post-browser">
    <form className="search-field" role="search" onSubmit={event => event.preventDefault()}><Icon name="search" /><label className="sr-only" htmlFor="post-search">글 제목과 설명 검색</label><input id="post-search" type="search" placeholder="어떤 기록을 찾고 있나요?" value={query} onChange={event => setQuery(event.target.value)} autoFocus={focusSearch} />{query && <button type="button" className="icon-button" onClick={() => setQuery('')} aria-label="검색어 지우기"><Icon name="close" /></button>}</form>
    <div className="filter-bar">
      {visibleTopics.length > 0 ? <div className="filters" aria-label="카테고리 필터">
        <button aria-pressed={topic === ''} onClick={() => setTopic('')}>전체 <span>{posts.length}</span></button>
        {visibleTopics.map(item => <button key={item.slug} aria-pressed={topic === item.slug} onClick={() => setTopic(item.slug)}>{item.title}</button>)}
      </div> : <span />}
      <span className="result-count" role="status">{filtered.length}개의 기록</span>
    </div>
    {tags.length > 0 && <div className="tag-filters" aria-label="태그 필터">
      {tags.map(item => <button key={item.tag} aria-pressed={tag === item.tag} onClick={() => setTag(tag === item.tag ? '' : item.tag)}>#{item.tag} <span>{item.count}</span></button>)}
    </div>}
    {filtered.length || !filtering ? <PostList posts={filtered} /> : <div className="empty-state"><p>찾으시는 기록이 없습니다.</p><p className="muted">다른 검색어로 찾아보세요.</p><button className="text-link" onClick={reset}>필터 초기화 <Icon name="arrow" /></button></div>}
  </div>;
}
