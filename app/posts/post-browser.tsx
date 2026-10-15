'use client';

import { useState } from 'react';
import type { Post } from '../../lib/phcms';
import { PostList } from '../post-list';
import { Icon } from '../components/icons';

export function PostBrowser({ posts, focusSearch }: { posts: Post[]; focusSearch: boolean }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const categories = [...new Set(posts.map(post => post.parent?.slug ?? '기록'))];
  const filtered = posts.filter(post => (!category || (post.parent?.slug ?? '기록') === category) && `${post.title} ${post.summary ?? ''}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <div className="post-browser">
    <form className="search-field" role="search" onSubmit={event => event.preventDefault()}><Icon name="search" /><label className="sr-only" htmlFor="post-search">글 제목과 설명 검색</label><input id="post-search" type="search" placeholder="어떤 기록을 찾고 있나요?" value={query} onChange={event => setQuery(event.target.value)} autoFocus={focusSearch} />{query && <button type="button" className="icon-button" onClick={() => setQuery('')} aria-label="검색어 지우기"><Icon name="close" /></button>}</form>
    <div className="filter-bar"><div className="filters" aria-label="카테고리 필터"><button aria-pressed={category === ''} onClick={() => setCategory('')}>전체 <span>{posts.length}</span></button>{categories.map(item => <button key={item} aria-pressed={category === item} onClick={() => setCategory(item)}>{item}</button>)}</div><span className="result-count" role="status">{filtered.length}개의 기록</span></div>
    {filtered.length || (!query && !category) ? <PostList posts={filtered} /> : <div className="empty-state"><p>찾으시는 기록이 없습니다.</p><p className="muted">다른 검색어로 찾아보세요.</p><button className="text-link" onClick={() => { setQuery(''); setCategory(''); }}>필터 초기화 <Icon name="arrow" /></button></div>}
  </div>;
}
