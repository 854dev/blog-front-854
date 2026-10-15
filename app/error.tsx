'use client';
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return <section className="section-page" role="alert"><header className="page-intro"><p className="eyebrow">A SHORT PAUSE</p><h1>잠시 쉬어 가는 중입니다<span className="section-dot">.</span></h1><p className="lead">글을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</p></header><button className="text-link" type="button" onClick={reset}>다시 불러오기 →</button></section>;
}
