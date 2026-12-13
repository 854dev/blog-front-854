'use client';
import { useEffect, useRef, useState } from 'react';
export function RefreshSession() {
  const started = useRef(false);
  const [error, setError] = useState(false);
  const refresh = async () => {
    setError(false);
    try {
      const response = await fetch('/admin/api/auth/refresh', { method: 'POST', credentials: 'same-origin' });
      if (response.ok) window.location.replace('/admin');
      else if (response.status === 401 || response.status === 403) window.location.replace('/admin/login');
      else setError(true);
    } catch { setError(true); }
  };
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void refresh();
  }, []);
  if (error) return <div><p role="alert">인증 서버에 연결하지 못했습니다. 로그인 상태는 유지됩니다.</p><button type="button" onClick={() => void refresh()}>다시 시도</button></div>;
  return <p role="status">로그인 상태를 갱신하고 있습니다…</p>;
}
