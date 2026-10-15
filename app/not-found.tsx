import Link from 'next/link';
export default function NotFound() {
  return <section className="section-page"><header className="page-intro"><p className="eyebrow">404 / A MISSING PAGE</p><h1>여기에는 아직<br />기록이 없네요<span className="section-dot">.</span></h1><p className="lead">주소가 바뀌었거나 공개되지 않은 페이지입니다.</p></header><Link href="/posts" className="text-link">기록으로 돌아가기 →</Link></section>;
}
