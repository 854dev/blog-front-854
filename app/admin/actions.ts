'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import {
  CmsError, createContent, deleteContent, getContent, isListed, listContents, parsePostForm, parseTopicForm, STATUSES, updateContent, type Status,
} from '../../lib/admin-cms';
import {
  adminConfig, checkPassword, createSession, loginLocked, recordLoginFailure, resetLoginFailures, SESSION_COOKIE, SESSION_TTL_SECONDS,
} from '../../lib/admin-session';
import { requireAdmin } from './auth';

export type FormState = { error?: string; values?: Record<string, string>; attempt: number };

const values = (form: FormData) => Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === 'string')) as Record<string, string>;
const failed = (prev: FormState, form: FormData, error: string): FormState => ({ error, values: values(form), attempt: prev.attempt + 1 });
const cmsMessage = (error: unknown) => {
  if (error instanceof CmsError) return error.userMessage;
  console.error('[admin] PH-CMS request failed', error);
  return 'PH-CMS에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';
};

// ---- Session ----

export async function login(prev: FormState, form: FormData): Promise<FormState> {
  const config = adminConfig();
  if (!config) return { error: '관리자 설정(ADMIN_PASSWORD, ADMIN_SESSION_SECRET)이 없습니다.', attempt: prev.attempt + 1 };
  if (loginLocked()) return { error: '로그인 실패가 많아 잠시 막혀 있습니다. 10분 뒤 다시 시도해 주세요.', attempt: prev.attempt + 1 };
  if (!checkPassword(config, String(form.get('password') ?? ''))) {
    recordLoginFailure();
    await new Promise(resolve => setTimeout(resolve, 600));
    return { error: '비밀번호가 맞지 않습니다.', attempt: prev.attempt + 1 };
  }
  resetLoginFailures();
  (await cookies()).set(SESSION_COOKIE, createSession(config), {
    httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/admin', maxAge: SESSION_TTL_SECONDS,
  });
  redirect('/admin');
}

export async function logout(): Promise<void> {
  (await cookies()).delete({ name: SESSION_COOKIE, path: '/admin' });
  redirect('/admin/login');
}

// ---- Content ----

// PH-CMS answers a duplicate active slug with HTTP 500, so check the channel first.
async function slugTaken(slug: string, exceptUid?: string): Promise<boolean> {
  const [topics, posts] = await Promise.all([listContents('topic'), listContents('post')]);
  return [...topics, ...posts].some(item => item.slug === slug && item.uid !== exceptUid);
}

const OWNERSHIP_MESSAGE = '이 항목은 서비스 키 계정 소유가 아니어서 비공개·임시저장으로 바꾸면 관리 목록에서 사라집니다. 상태는 원래대로 되돌렸습니다. README의 --adopt-to로 소유권을 옮긴 뒤 다시 시도해 주세요.';
class OwnershipError extends Error {}

// Leaving 'published' hides items the key account does not own (see isListed). Undo such a change.
async function updateKeepingListed(uid: string, body: Record<string, unknown> & { status?: Status }) {
  const before = body.status && body.status !== 'published' ? await getContent(uid) : null;
  const saved = await updateContent(uid, body);
  if (before && before.status !== body.status && !await isListed(uid)) {
    await updateContent(uid, { status: before.status });
    throw new OwnershipError();
  }
  return saved;
}

const writeMessage = (error: unknown) => error instanceof OwnershipError ? OWNERSHIP_MESSAGE : cmsMessage(error);

export async function saveTopic(prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const uid = String(form.get('uid') ?? '') || undefined;
  const parsed = parseTopicForm(form);
  if (!parsed.ok) return failed(prev, form, parsed.error);
  try {
    if (await slugTaken(parsed.value.slug, uid)) return failed(prev, form, '같은 slug가 이미 있습니다.');
    if (uid) {
      const { type: _type, ...body } = parsed.value;
      await updateKeepingListed(uid, body);
    } else {
      await createContent(parsed.value);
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
  await requireAdmin();
  const uid = String(form.get('uid') ?? ''), status = statusFrom(form);
  if (!uid || !status) redirect('/admin?error=invalid');
  try {
    await updateKeepingListed(uid, { status });
  } catch (error) {
    if (error instanceof OwnershipError) redirect('/admin?error=ownership');
    cmsMessage(error);
    redirect('/admin?error=status');
  }
  revalidatePath('/admin');
  redirect('/admin?saved=status');
}

export async function savePost(prev: FormState, form: FormData): Promise<FormState> {
  await requireAdmin();
  const uid = String(form.get('uid') ?? '') || undefined;
  const parsed = parsePostForm(form);
  if (!parsed.ok) return failed(prev, form, parsed.error);
  let savedUid: string;
  try {
    if (await slugTaken(parsed.value.slug, uid)) return failed(prev, form, '같은 slug가 이미 있습니다.');
    if (uid) {
      const { type: _type, ...body } = parsed.value;
      savedUid = (await updateKeepingListed(uid, body)).uid;
    } else {
      savedUid = (await createContent(parsed.value)).uid;
    }
  } catch (error) {
    return failed(prev, form, writeMessage(error));
  }
  revalidatePath('/admin');
  redirect(`/admin/posts/${encodeURIComponent(savedUid)}?saved=1`);
}

export async function removePost(form: FormData): Promise<void> {
  await requireAdmin();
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
// Note: service-key listContents('post') only returns posts visible to the agent (owned non-public + published).
// Posts authored outside /admin in draft/private state must be adopted via setup-phcms.mjs --adopt-to first.
export async function removeTopic(form: FormData): Promise<void> {
  await requireAdmin();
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
