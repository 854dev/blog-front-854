import type { Metadata } from 'next';
import Link from 'next/link';
import { loadSinglePage, singleMetadata, SingleTopicView } from '../components/single-topic';
import { Icon } from '../components/icons';

export const dynamic = 'force-dynamic';
const staticMetadata: Metadata = { title: '프로젝트', description: '아이디어를 실제로 옮기는 작은 작업들.', alternates: { canonical: '/projects' } };

// A published single topic with this slug replaces the static page; otherwise (or if the CMS is down) the static page stays.
async function single() {
  return loadSinglePage('projects').catch(error => { console.error('[projects] PH-CMS unavailable; showing the static page', error); return null; });
}

export async function generateMetadata(): Promise<Metadata> {
  const page = await single();
  return page ? singleMetadata(page) : staticMetadata;
}
export default async function Projects() {
  const page = await single();
  if (page) return <SingleTopicView {...page} />;
  return <section className="section-page"><header className="page-intro"><p className="eyebrow">IDEAS TURNED INTO THINGS</p><h1>만드는 것들<span className="section-dot">.</span></h1><p className="lead">작은 필요에서 시작해, 직접 만들고 다듬는 작업들.<br />이곳에 하나씩 소개합니다.</p></header>
    <div className="project-list"><article className="project-entry"><span className="project-index">01 /</span><div><span className="category">개인 프로젝트</span><h2>854sw — 개인 블로그</h2><p>개발하며 배운 것과 작업 과정을 기록하는 공간입니다. 읽기에 집중할 수 있는 여백과 두 가지 테마, 간결한 글 목록으로 구성했습니다.</p><p className="project-meta">NEXT.JS · REACT · TYPESCRIPT · PH-CMS</p><Link href="/" className="text-link">지금 보고 있는 공간 <Icon name="arrow" /></Link></div></article></div>
    <div className="home-note"><span className="note-mark" aria-hidden="true">✳</span><div><h2>다음 작업도 이곳에 남길 예정입니다.</h2><p>공개할 수 있는 프로젝트와 그 과정을 차근차근 정리합니다.</p></div></div>
  </section>;
}
