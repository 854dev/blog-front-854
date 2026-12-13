import { setStatus } from './actions';
import type { AdminContent, Status } from '../../lib/admin-cms';

export const statusLabels: Record<Status, string> = { draft: '임시저장', published: '발행', private: '비공개' };

export function formatDate(value: string | null | undefined): string {
  if (!value) return '—';
  return new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' }).format(new Date(value));
}

export function StatusBadge({ status }: { status: Status }) {
  return <span className={`admin-status is-${status}`}>{statusLabels[status]}</span>;
}

export function StatusButtons({ item }: { item: AdminContent }) {
  const next: Status[] = item.status === 'published' ? ['private'] : ['published', ...(item.status === 'draft' ? ['private' as const] : [])];
  return <div className="admin-row-actions">{next.map(status => <form key={status} action={setStatus}>
    <input type="hidden" name="uid" value={item.uid} />
    <input type="hidden" name="status" value={status} />
    <button type="submit" className="admin-link">{status === 'published' ? '발행' : '비공개'}</button>
  </form>)}</div>;
}

const notices: Record<string, string> = {
  status: '상태를 바꿨습니다.', deleted: '글을 삭제했습니다.', 'topic-deleted': '토픽을 삭제했습니다.', 1: '저장했습니다.',
};
const errors: Record<string, string> = {
  invalid: '요청이 올바르지 않습니다.',
  ownership: '서비스 키 계정 소유가 아닌 항목이라 비공개·임시저장으로 바꾸면 관리 목록에서 사라집니다. 상태를 되돌렸습니다. README의 --adopt-to로 소유권을 옮겨 주세요.',
  'topic-has-posts': '이 토픽에 글이 있어 삭제하지 않았습니다. 글을 먼저 다른 토픽으로 옮기거나 삭제해 주세요.', status: '상태를 바꾸지 못했습니다. 서버 로그를 확인해 주세요.', delete: '삭제하지 못했습니다. 서버 로그를 확인해 주세요.',
};

export function Notice({ saved, error }: { saved?: string; error?: string }) {
  if (error && errors[error]) return <p className="admin-alert" role="alert">{errors[error]}</p>;
  if (saved && notices[saved]) return <p className="admin-notice" role="status">{notices[saved]}</p>;
  return null;
}
