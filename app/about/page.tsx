import type { Metadata } from 'next';
import Link from 'next/link';
import { loadSinglePage, singleMetadata, SingleTopicView } from '../components/single-topic';
import { Workspace } from '../components/workspace';
import { Icon } from '../components/icons';

export const dynamic = 'force-dynamic';
const staticMetadata: Metadata = { title: '소개', description: '만들고 배우고 기록하는 개발자, 안상봉.', alternates: { canonical: '/about' } };

// A published single topic with this slug replaces the static page; otherwise (or if the CMS is down) the static page stays.
async function single() {
  return loadSinglePage('about').catch(error => { console.error('[about] PH-CMS unavailable; showing the static page', error); return null; });
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await single();
  return page ? singleMetadata(page) : staticMetadata;
}
export default async function About() {
  const page = await single();
  if (page) return <SingleTopicView {...page} />;
  return <section className="section-page"><header className="about-intro"><div><p className="eyebrow">THE PERSON BEHIND THE NOTES</p><h1>안녕하세요,<br />안상봉입니다<span className="section-dot">.</span></h1><p className="lead">코드를 쓰고, 작은 아이디어를 실험하고,<br />그 과정에서 배운 것을 기록합니다.</p></div><Workspace /></header>
    <div className="about-body"><section><h2>만들면서 배웁니다.</h2><p>생각을 실제로 쓸 수 있는 무언가로 옮기는 과정에 관심이 있습니다. 웹과 소프트웨어, AI를 활용한 도구를 만들며 만나는 문제와 선택을 이 공간에 남기려고 합니다.</p></section>
      <section><h2>이곳에 남기는 것들</h2><p>작업 중 발견한 작은 해결책, 새로운 기술을 익히며 쓴 메모, 그리고 만드는 과정에 대한 생각. 완성된 결과뿐 아니라 그 결과에 도달하기까지의 과정도 함께 기록합니다.</p><ul className="interest-list"><li>웹 개발</li><li>AI · 자동화</li><li>작은 도구 만들기</li><li>개발 기록</li></ul></section>
      <section><h2>천천히, 꾸준히.</h2><p>지금의 메모가 다음의 나에게, 그리고 비슷한 문제를 만난 누군가에게 도움이 되면 좋겠습니다.</p><Link className="text-link" href="/posts">최근에 쓴 기록 읽기 <Icon name="arrow" /></Link></section></div>
  </section>;
}
