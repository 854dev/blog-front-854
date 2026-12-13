import type { Post, Topic } from './phcms';

// Design fixtures, never used in production or as a fallback for CMS failures.
const topic = (uid: string, slug: string, title: string, sort_order: number, settings: Partial<Topic['settings']> = {}): Topic => ({
  uid, slug, title, summary: null, status: 'published', sort_order,
  settings: { showInNav: false, displayMode: 'list', navLabel: null, ...settings },
});

export const previewTopics: Topic[] = [
  topic('topic-dev', 'dev-notes', '개발 노트', 1, { showInNav: true, navLabel: '노트' }),
  topic('topic-ai', 'ai', 'AI · 자동화', 2),
  topic('topic-making', 'making', '만드는 과정', 3),
  topic('topic-now', 'now', '지금 하는 일', 4, { showInNav: true, displayMode: 'single', navLabel: '지금' }),
];

const text = (value: string, marks?: object[]) => ({ type: 'text', text: value, ...(marks ? { marks } : {}) });
const paragraph = (...content: object[]) => ({ type: 'paragraph', content });

const previewBlocks = { schemaVersion: 1, blocks: [
  { id: 'intro', type: 'richText', doc: { type: 'doc', content: [
    paragraph(text('이 글은 화면 구성을 확인하기 위한 미리보기 글입니다. 실제 발행 콘텐츠가 아닙니다.')),
    paragraph(text('좋은 도구는 쓰는 사람의 일을 '), text('조금 더 단순하게', [{ type: 'bold' }]), text(' 만듭니다. 해야 할 일을 분명하게 적고, '), text('가장 작은 단위', [{ type: 'italic' }]), text('부터 움직이게 만드는 것에서 시작합니다.')),
    { type: 'heading', attrs: { level: 1 }, content: [text('먼저 문제를 적습니다')] },
    paragraph(text('새로운 기능이 필요하다고 느낄 때면, 그 기능으로 무엇이 달라지는지 한 문장으로 적어 봅니다. '), text('작업 기록', [{ type: 'link', attrs: { href: 'https://example.com/notes' } }]), text('도 함께 남깁니다.')),
    { type: 'bullet_list', content: [
      { type: 'list_item', content: [paragraph(text('문제를 한 문장으로 적기'))] },
      { type: 'list_item', content: [paragraph(text('손으로 만져 볼 수 있는 흐름 하나 완성하기'))] },
    ] },
    { type: 'blockquote', content: [text('짧은 메모 하나가 다음의 나에게 괜찮은 출발점이 됩니다.')] },
    { type: 'code_block', content: [text('pnpm test && pnpm typecheck')] },
  ] } },
  { id: 'card', type: 'linkPreview', url: 'https://example.com/', preview: { title: '예시 링크 카드', description: '외부 이미지는 표시하지 않는 링크 카드입니다.', siteName: 'example.com' } },
] };

export const previewPosts: Post[] = [
  {
    uid: 'preview-1', slug: 'small-and-clear', title: '작게 만들고, 오래 쓰는 소프트웨어',
    summary: '기능을 더하기 전에, 지금 풀어야 할 문제를 다시 묻는 일.',
    published_at: '2026-10-06T00:00:00Z', parent: { uid: 'topic-dev', type: 'topic', slug: 'dev-notes' }, tags: ['설계', '도구'],
    detail: { content_blocks: previewBlocks, text: '이 글은 화면 구성을 확인하기 위한 미리보기 글입니다. 실제 발행 콘텐츠가 아닙니다.\n\n좋은 도구는 쓰는 사람의 일을 조금 더 단순하게 만듭니다. 만드는 과정도 비슷합니다. 해야 할 일을 분명하게 적고, 가장 작은 단위부터 움직이게 만드는 것에서 시작합니다.\n\n먼저 문제를 적습니다\n\n새로운 기능이 필요하다고 느낄 때면, 그 기능으로 무엇이 달라지는지 한 문장으로 적어 봅니다. 문장이 길어진다면 아직 문제가 충분히 작아지지 않은 것일 수 있습니다.\n\n작은 단위로 확인합니다\n\n완벽한 구조를 먼저 만들기보다 실제로 쓸 수 있는 흐름 하나를 완성합니다. 손으로 만져 볼 수 있는 결과가 생기면 다음 선택도 더 분명해집니다.\n\n기록은 다음 작업의 시작입니다\n\n어떤 선택을 했는지, 무엇이 기대와 달랐는지를 남깁니다. 짧은 메모 하나가 다음의 나에게 꽤 괜찮은 출발점이 됩니다.' },
  },
  {
    uid: 'preview-2', slug: 'tools-and-context', title: 'AI에게 도구를 연결한다는 것',
    summary: '모델의 답변이 실제 작업으로 이어지기까지, 도구와 맥락을 살펴봅니다.',
    published_at: '2026-09-28T00:00:00Z', parent: { uid: 'topic-ai', type: 'topic', slug: 'ai' }, tags: ['AI', '도구'],
    detail: { text: '이 글은 디자인 미리보기용 예시입니다.\n\n도구를 연결하는 일은 모델이 할 수 있는 행동의 범위를 정하는 일이기도 합니다. 읽기와 쓰기를 구분하고, 각 작업에 필요한 맥락만 건네는 작은 설계부터 시작해 봅니다.\n\n결과를 확인할 수 있는 흐름\n\n자동화의 마지막에는 결과를 확인하는 단계가 필요합니다. 어떤 입력으로 어떤 작업을 했는지 남겨 두면, 문제가 생겼을 때도 출발점을 찾기 쉽습니다.' },
  },
  {
    uid: 'preview-3', slug: 'a-place-to-write', title: '기록이 쌓이는 공간을 만드는 일',
    summary: '읽기 편한 폭, 조용한 색, 그리고 조금의 여백에 대하여.',
    published_at: '2026-09-19T00:00:00Z', parent: { uid: 'topic-making', type: 'topic', slug: 'making' }, tags: ['디자인'],
    detail: { text: '이 글은 디자인 미리보기용 예시입니다.\n\n개인 홈페이지를 만드는 일은 어떤 이야기를 남길지 고르는 일에서 시작됩니다. 멋진 소개보다 자주 돌아와 쓸 수 있는 공간이 되었으면 합니다.\n\n읽기에 편안한 공간\n\n줄의 길이를 줄이고, 글과 글 사이에 여백을 둡니다. 장식은 내용에서 한 발짝 물러나도록 배치합니다. 작은 선택들이 모이면 읽는 경험도 달라집니다.' },
  },
  {
    uid: 'preview-4', slug: 'notes-after-building', title: '작업이 끝난 뒤에 남기는 메모',
    summary: '잘된 것과 아쉬운 것을 기록하며 다음 작업을 준비합니다.',
    published_at: '2026-09-10T00:00:00Z', parent: { uid: 'topic-dev', type: 'topic', slug: 'dev-notes' }, tags: ['회고', '설계'],
    detail: { text: '이 글은 디자인 미리보기용 예시입니다.\n\n작업이 끝나면 가장 기억에 남는 선택 하나를 적습니다. 왜 그 방법을 골랐는지, 다시 한다면 무엇을 바꿀지 짧게 남기는 것만으로도 충분합니다.' },
  },
  {
    uid: 'preview-now', slug: 'now-2026', title: '요즘 하고 있는 일', summary: '지금 집중하고 있는 작업과 관심사.',
    published_at: '2026-10-01T00:00:00Z', parent: { uid: 'topic-now', type: 'topic', slug: 'now' }, tags: [],
    detail: { text: '이 페이지는 single 토픽 미리보기입니다.\n\n개인 블로그와 작은 도구를 다듬고 있습니다.' },
  },
].map(post => ({ ...post, status: 'published', type: 'post', parent_content: { status: 'published' } }));
