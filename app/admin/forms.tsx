'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { login, saveTopic, type FormState } from './actions';
import type { AdminContent } from '../../lib/admin-cms';
import { topicSettings } from '../../lib/topic-settings';

export const initial: FormState = { attempt: 0 };
export const statusLabels = { draft: '임시저장', published: '발행', private: '비공개' } as const;

export function Submit({ children, disabled = false }: { children: React.ReactNode; disabled?: boolean }) {
  const { pending } = useFormStatus();
  return <button className="admin-button" type="submit" disabled={pending || disabled}>{pending ? '처리 중…' : children}</button>;
}

export function ErrorText({ error }: { error?: string }) {
  return error ? <p className="admin-alert" role="alert">{error}</p> : null;
}

export function LoginForm() {
  const [state, action] = useActionState(login, initial);
  return <form action={action} className="admin-form admin-login">
    <label>이메일<input name="email" type="email" autoComplete="username" required autoFocus /></label>
    <label>비밀번호<input name="password" type="password" autoComplete="current-password" required /></label>
    <ErrorText error={state.error} />
    <Submit>로그인</Submit>
  </form>;
}

export function TopicForm({ topic }: { topic?: AdminContent }) {
  const [state, action] = useActionState(saveTopic, initial);
  const settings = topicSettings(topic?.detail?.attributes);
  const v = state.values ?? (topic ? {
    title: topic.title, slug: topic.slug ?? '', status: topic.status, sortOrder: String(topic.sort_order ?? 0),
    navLabel: settings.navLabel ?? '', displayMode: settings.displayMode, ...(settings.showInNav ? { showInNav: 'on' } : {}),
  } : {});
  return <form key={state.attempt} action={action} className={topic ? 'admin-form admin-topic-form is-edit' : 'admin-form admin-topic-form'}>
    {topic && <input type="hidden" name="uid" value={topic.uid} />}
    <div className="admin-row">
      <label>토픽 이름<input name="title" required maxLength={200} defaultValue={v.title} /></label>
      <label>slug<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} defaultValue={v.slug} /></label>
      <label>상태<select name="status" defaultValue={v.status ?? 'published'}>
        {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    <div className="admin-row admin-row-settings">
      <label>표시 방식<select name="displayMode" defaultValue={v.displayMode ?? 'list'}>
        <option value="list">목록(list)</option>
        <option value="single">한 페이지(single)</option>
      </select></label>
      <label>메뉴 이름 <small>비우면 토픽 이름</small><input name="navLabel" maxLength={20} defaultValue={v.navLabel} /></label>
      <label>메뉴 순서<input name="sortOrder" type="number" min={-9999} max={9999} step={1} defaultValue={v.sortOrder ?? '0'} /></label>
      <label className="admin-check"><input type="checkbox" name="showInNav" defaultChecked={v.showInNav === 'on'} />메뉴에 표시</label>
    </div>
    <ErrorText error={state.error} />
    <div className="admin-actions"><Submit>{topic ? '저장' : '토픽 추가'}</Submit></div>
  </form>;
}

export function ConfirmButton({ children, message }: { children: React.ReactNode; message: string }) {
  return <button className="admin-button is-danger" type="submit" onClick={event => { if (!confirm(message)) event.preventDefault(); }}>{children}</button>;
}
