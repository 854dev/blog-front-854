'use server';

import { redirect, unstable_rethrow } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  CmsError, createContent, mediaAttachmentsFor, mergeTopicAttributes, deleteContent, getContent, listContents, parsePostForm, parseTopicForm, STATUSES, updateContent, type Status,
} from '../../lib/admin-cms';
import { AuthError, cmsFetch, loginCms } from '../../lib/admin-session';
import { clearTokens, requireAdmin, storeTokens } from './auth';

export type FormState = { error?: string; values?: Record<string, string>; attempt: number };

const values = (form: FormData) => Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')) as Record<string, string>;
const failed = (prev: FormState, form: FormData, error: string): FormState => ({ error, values: values(form), attempt: prev.attempt + 1 });
const cmsMessage = (error: unknown) => {
  unstable_rethrow(error);
  if (error instanceof CmsError) return error.userMessage;
  console.error('[admin] PH-CMS request failed');
  return 'PH-CMS에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';
};

// ---- Session ----

export async function login(prev: FormState, form: FormData): Promise<FormState> {
  try {
    const pair = await loginCms(String(form.get('email') ?? '').trim(), String(form.get('password') ?? ''));
    await storeTokens(pair);
  } catch (error) {
    if (error instanceof AuthError && [400, 401, 403, 404].includes(error.status)) {
      return { error: error.status === 403 ? '관리자 권한이 없거나 사용할 수 없는 계정입니다(403).' : '이메일 또는 비밀번호를 확인해 주세요(401).', attempt: prev.attempt + 1 };
    }
    return { error: '인증 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.', attempt: prev.attempt + 1 };
  }
  redirect('/admin');
}
export async function logout(): Promise<void> {
  await clearTokens();
  try { await cmsFetch('auth/logout', { method: 'POST' }); } catch { /* Local cookies are already gone. */ }
  redirect('/admin/login');
}

// ---- Content ----

// Check first for immediate feedback; PH-CMS also enforces channel slug uniqueness.
async function slugTaken(slug: string, exceptUid?: string): Promise<boolean> {
  const [topics, posts] = await Promise.all([listContents('topic'), listContents('post')]);
  return [...topics, ...posts].some(item => item.slug === slug && item.uid !== exceptUid);
}

const writeMessage = cmsMessage;

export async function saveTopic(prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin(true);
  const uid = String(form.get('uid') ?? '') || undefined;
  const parsed = parseTopicForm(form);
  if (!parsed.ok) return failed(prev, form, parsed.error);
  try {
    if (await slugTaken(parsed.value.slug, uid)) return failed(prev, form, '같은 slug가 이미 있습니다.');
    const { type, title, slug, status, sortOrder, settings } = parsed.value;
    if (uid) {
      // Merge into the stored attributes: keys written by other tools (e.g. PH-CMS admin-ui) survive.
      const current = await getContent(uid);
      if (!current || current.type !== 'topic') return failed(prev, form, '토픽을 찾지 못했습니다.');
      await updateContent(uid, { title, slug, status, sortOrder, attributes: mergeTopicAttributes(current.detail?.attributes, settings) });
    } else {
      await createContent({ type, title, slug, status, sortOrder, attributes: mergeTopicAttributes({}, settings) });
    }
  } catch (error) {
    return failed(prev, form, writeMessage(error));
  }
  revalidatePath('/admin');
  if (uid) redirect(`/admin/topics/${encodeURIComponent(uid)}?saved=1`);
  return { attempt: prev.attempt + 1 };
}

function statusFrom(form: FormData): Status | null {
  const value = String(form.get('status') ?? '');
  return (STATUSES as readonly string[]).includes(value) ? value as Status : null;
}

// Used by the list buttons (topic and post). Errors redirect with a short code; no CMS text reaches the URL.
export async function setStatus(form: FormData): Promise<void> {
  await requireAdmin(true);
  const uid = String(form.get('uid') ?? ''), status = statusFrom(form);
  if (!uid || !status) redirect('/admin?error=invalid');
  try {
    await updateContent(uid, { status });
  } catch (error) {
    cmsMessage(error);
    redirect('/admin?error=status');
  }
  revalidatePath('/admin');
  redirect('/admin?saved=status');
}

export async function savePost(prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin(true);
  const uid = String(form.get('uid') ?? '') || undefined;
  const parsed = parsePostForm(form);
  if (!parsed.ok) return failed(prev, form, parsed.error);
  let savedUid: string;
  try {
    if (await slugTaken(parsed.value.slug, uid)) return failed(prev, form, '같은 slug가 이미 있습니다.');
    const { type: _type, contentBlocks, ...fields } = parsed.value;
    if (uid) {
      const current = await getContent(uid);
      if (!current || current.type !== 'post') return failed(prev, form, '글을 찾지 못했습니다.');
      const mediaAttachments = mediaAttachmentsFor(contentBlocks, current.detail?.media_attachments ?? []);
      savedUid = (await updateContent(uid, { ...fields, contentBlocks, ...(mediaAttachments ? { mediaAttachments } : {}) })).uid;
    } else {
      const mediaAttachments = mediaAttachmentsFor(contentBlocks);
      savedUid = (await createContent({ ...parsed.value, ...(mediaAttachments ? { mediaAttachments } : {}) })).uid;
    }
  } catch (error) {
    return failed(prev, form, writeMessage(error));
  }
  revalidatePath('/admin');
  redirect(`/admin/posts/${encodeURIComponent(savedUid)}?saved=1`);
}

export async function removePost(form: FormData): Promise<void> {
  await requireAdmin(true);
  const uid = String(form.get('uid') ?? '');
  if (!uid) redirect('/admin?error=invalid');
  let notPost = false;
  try {
    const existing = await getContent(uid);
    if (!existing || existing.type !== 'post') {
      notPost = true;
    } else {
      await deleteContent(uid);
    }
  } catch (error) {
    cmsMessage(error);
    redirect(`/admin/posts/${encodeURIComponent(uid)}?error=delete`);
  }
  if (notPost) redirect(`/admin/posts/${encodeURIComponent(uid)}?error=delete`);
  revalidatePath('/admin');
  redirect('/admin?saved=deleted');
}

// PH-CMS deletes a topic even when posts remain under it (they stay, orphaned), so refuse that here.
// System administrator JWTs also list other authors' draft/private posts.
export async function removeTopic(form: FormData): Promise<void> {
  await requireAdmin(true);
  const uid = String(form.get('uid') ?? '');
  if (!uid) redirect('/admin?error=invalid');
  const back = `/admin/topics/${encodeURIComponent(uid)}`;
  let blocked: 'delete' | 'topic-has-posts' | null = null;
  try {
    const existing = await getContent(uid);
    if (!existing || existing.type !== 'topic') {
      blocked = 'delete';
    } else if ((await listContents('post')).some(post => post.parent?.uid === uid)) {
      blocked = 'topic-has-posts';
    } else {
      await deleteContent(uid);
    }
  } catch (error) {
    cmsMessage(error);
    redirect(`${back}?error=delete`);
  }
  if (blocked) redirect(`${back}?error=${blocked}`);
  revalidatePath('/admin');
  redirect('/admin?saved=topic-deleted');
}
