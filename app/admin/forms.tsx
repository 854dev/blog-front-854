'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { login, savePost, saveTopic, type FormState } from './actions';
import type { AdminContent } from '../../lib/admin-cms';

const initial: FormState = { attempt: 0 };
const statusLabels = { draft: '임시저장', published: '발행', private: '비공개' } as const;

function Submit({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return <button className="admin-button" type="submit" disabled={pending}>{pending ? '처리 중…' : children}</button>;
}

function ErrorText({ error }: { error?: string }) {
  return error ? <p className="admin-alert" role="alert">{error}</p> : null;
}

export function LoginForm() {
  const [state, action] = useActionState(login, initial);
  return <form action={action} className="admin-form admin-login">
    <label>비밀번호<input name="password" type="password" autoComplete="current-password" required autoFocus /></label>
    <ErrorText error={state.error} />
    <Submit>로그인</Submit>
  </form>;
}

export function TopicForm({ topic }: { topic?: AdminContent }) {
  const [state, action] = useActionState(saveTopic, initial);
  const v = state.values ?? (topic ? { title: topic.title, slug: topic.slug ?? '', status: topic.status } : {});
  return <form key={state.attempt} action={action} className={topic ? 'admin-form admin-inline is-edit' : 'admin-form admin-inline'}>
    {topic && <input type="hidden" name="uid" value={topic.uid} />}
    <label>토픽 이름<input name="title" required maxLength={200} defaultValue={v.title} /></label>
    <label>slug<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} defaultValue={v.slug} /></label>
    <label>상태<select name="status" defaultValue={v.status ?? 'published'}>
      {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </select></label>
    <Submit>{topic ? '저장' : '토픽 추가'}</Submit>
    <ErrorText error={state.error} />
  </form>;
}

export function PostForm({ post, topics }: { post?: AdminContent; topics: AdminContent[] }) {
  const [state, action] = useActionState(savePost, initial);
  const v = state.values ?? {
    title: post?.title ?? '', slug: post?.slug ?? '', summary: post?.summary ?? '', parentUid: post?.parent?.uid ?? '',
    status: post?.status ?? 'draft', text: post?.detail?.text ?? '',
  };
  return <form key={state.attempt} action={action} className="admin-form">
    {post && <input type="hidden" name="uid" value={post.uid} />}
    <label>제목<input name="title" required maxLength={200} defaultValue={v.title} /></label>
    <div className="admin-row">
      <label>slug<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} defaultValue={v.slug} /></label>
      <label>토픽<select name="parentUid" required defaultValue={v.parentUid}>
        <option value="" disabled>선택</option>
        {topics.map(topic => <option key={topic.uid} value={topic.uid}>{topic.title}{topic.status === 'published' ? '' : ` (${statusLabels[topic.status]})`}</option>)}
      </select></label>
      <label>상태<select name="status" defaultValue={v.status}>
        {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    <label>요약<input name="summary" maxLength={500} defaultValue={v.summary} /></label>
    <label><span>본문 <small>일반 텍스트로 표시됩니다</small></span><textarea name="text" rows={18} defaultValue={v.text} /></label>
    <ErrorText error={state.error} />
    <div className="admin-actions"><Submit>{post ? '저장' : '만들기'}</Submit></div>
  </form>;
}

export function ConfirmButton({ children, message }: { children: React.ReactNode; message: string }) {
  return <button className="admin-button is-danger" type="submit" onClick={event => { if (!confirm(message)) event.preventDefault(); }}>{children}</button>;
}
