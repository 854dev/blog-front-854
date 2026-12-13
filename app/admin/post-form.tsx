'use client';

// Kept apart from forms.tsx so only the post pages load the editor (Tiptap, zod).
import { useActionState, useState } from 'react';
import { savePost } from './actions';
import type { AdminContent } from '../../lib/admin-cms';
import type { ContentBlockDocument } from '../../lib/content-block.schema';
import type { MediaMap } from '../../lib/blocks';
import { topicSettings } from '../../lib/topic-settings';
import { BlocksEditor } from './blocks-editor';
import { ErrorText, initial, statusLabels, Submit } from './forms';

function parseBlocks(json: string | undefined): ContentBlockDocument | undefined {
  try { return json ? JSON.parse(json) ?? undefined : undefined; } catch { return undefined; }
}

type PostFormProps = { post?: AdminContent; topics: AdminContent[]; initialBlocks?: ContentBlockDocument; media?: MediaMap };

export function PostForm({ post, topics, initialBlocks, media }: PostFormProps) {
  const [state, action] = useActionState(savePost, initial);
  const [uploading, setUploading] = useState(false);
  const [uploadedMedia, setUploadedMedia] = useState<MediaMap>({});
  const v = state.values ?? {
    title: post?.title ?? '', slug: post?.slug ?? '', summary: post?.summary ?? '', parentUid: post?.parent?.uid ?? '',
    status: post?.status ?? 'draft', tags: (post?.tags ?? []).join(', '),
  };
  return <form key={state.attempt} action={action} className="admin-form" onSubmit={event => { if (uploading) event.preventDefault(); }}>
    {post && <input type="hidden" name="uid" value={post.uid} />}
    <label>제목<input name="title" required maxLength={200} defaultValue={v.title} /></label>
    <div className="admin-row">
      <label>slug<input name="slug" required pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={100} defaultValue={v.slug} /></label>
      <label>토픽<select name="parentUid" required defaultValue={v.parentUid}>
        <option value="" disabled>선택</option>
        {topics.map(topic => <option key={topic.uid} value={topic.uid}>{topic.title}{topic.status === 'published' ? '' : ` (${statusLabels[topic.status]})`}{topicSettings(topic.detail?.attributes).displayMode === 'single' ? ' · 한 페이지' : ''}</option>)}
      </select></label>
      <label>상태<select name="status" defaultValue={v.status}>
        {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></label>
    </div>
    <label>요약<input name="summary" maxLength={500} defaultValue={v.summary} /></label>
    <label>태그 <small>쉼표로 구분, 최대 20개</small><input name="tags" maxLength={1000} placeholder="예: Next.js, 회고" defaultValue={v.tags} /></label>
    <BodyField initial={state.values ? parseBlocks(state.values.contentBlocks) : initialBlocks} media={{ ...media, ...uploadedMedia }} onBusyChange={setUploading} onMedia={(uid, url) => setUploadedMedia(previous => ({ ...previous, [uid]: { url, type: 'image' } }))} />
    <ErrorText error={state.error} />
    <div className="admin-actions"><Submit disabled={uploading}>{post ? '저장' : '만들기'}</Submit></div>
  </form>;
}

// The editor state travels with the form as one hidden JSON field; the server validates it again.
function BodyField({ initial, media, onBusyChange, onMedia }: { initial?: ContentBlockDocument; media?: MediaMap; onBusyChange: (busy: boolean) => void; onMedia: (uid: string, url: string) => void }) {
  const [blocks, setBlocks] = useState(initial);
  return <div className="admin-body-field">
    <span className="admin-field-label">본문</span>
    <input type="hidden" name="contentBlocks" value={blocks ? JSON.stringify(blocks) : ''} />
    <BlocksEditor value={blocks} media={media} onChange={setBlocks} onBusyChange={onBusyChange} onMedia={onMedia} />
  </div>;
}
