# 854sw.kr 홈페이지

Next.js 개인 홈페이지. 공개 화면은 읽기 전용이고, 글 관리는 `/admin`에서 합니다. `blog-front-854-redesign`의 아이보리/차콜 테마, 손그림 삽화와 반응형 화면을 적용했습니다. 블로그 글의 원본은 PH-CMS `854sw-blog` 채널이며 댓글·로컬 MDX는 사용하지 않습니다.

## 실행

Node.js 22.18 이상과 pnpm을 사용합니다. 기본 개발·운영 포트는 기존과 같은 3000입니다.

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local   # 값을 채운다
pnpm dev
```

환경 변수는 `.env.example`에 있습니다. 모두 서버에서만 읽습니다. `PHCMS_API_BASE_URL`은 PH-CMS API prefix까지 포함합니다(예: `http://localhost:8000/api/v2`). 글은 `{PHCMS_API_BASE_URL}/channels/854sw-blog/contents`에서 읽습니다. `SITE_URL`은 sitemap/RSS 절대 링크의 사이트 주소로, 생략하면 `https://854sw.kr`입니다. 운영에서는 반드시 실제 서버 주소를 지정합니다. 서버 측 요청만 수행하며 브라우저에는 API 서버 주소나 인증정보를 노출하지 않습니다. `/posts` 목록과 상세는 매번 공개 API를 조회하여 비공개·삭제된 글이 오래된 캐시로 노출되지 않게 합니다. PH-CMS가 느리거나 다운되면 안전한 오류 화면을 표시합니다.

## PH-CMS 채널 준비

`scripts/setup-phcms.mjs`가 PH-CMS API로 `854sw-blog` 채널을 만듭니다. 계층은 `topic`(최상위) → `post`이고, 발행된 글은 누구나 읽으며 쓰기는 채널 소유자·관리자만 합니다. 채널이 이미 있으면 건드리지 않습니다. 시스템 관리자 계정이 필요합니다.

```bash
PHCMS_API_BASE_URL=http://localhost:8000/api/v2 PHCMS_ADMIN_EMAIL=<관리자> PHCMS_ADMIN_PASSWORD=<비밀번호> \
PHCMS_AGENT_EMAIL=<새 agent 이메일> node scripts/setup-phcms.mjs --issue-key [--key-days 365]
```

- `--issue-key`: PH-CMS는 서비스 키를 관리자가 아닌 `agent` 계정에만 발급합니다. 스크립트가 agent 계정을 새로 만들고, 채널에 가입시켜 채널 관리자로 지정한 뒤 키를 발급합니다. 키는 표준 출력에 한 번만 나옵니다. 서버 환경 변수 `PHCMS_SERVICE_KEY`에만 넣습니다.
- 정책에 `readBoundaryTypes: ["topic"]`를 넣습니다. 토픽이 비공개·임시저장이면 그 아래 글도 PH-CMS 공개 API에서 읽을 수 없습니다. 이미 있는 채널에 이 설정이 없으면 스크립트가 경고합니다.
- 소유권: PH-CMS는 임시저장·비공개 글을 작성자·소유자에게만 목록으로 보여 줍니다(채널 관리자도 제외). 그래서 `--issue-key`는 채널의 기존 콘텐츠 소유권을 새 agent로 모두 옮깁니다. PH-CMS 관리 화면 등 다른 곳에서 글을 쓴 뒤에는 `--adopt-to <agent UID>`(스크립트가 출력한 `usr_...`)로 다시 옮깁니다. 옮기지 않은 항목을 /admin에서 비공개·임시저장으로 바꾸면 목록에서 사라지므로, /admin은 이를 감지해 상태를 되돌리고 안내합니다.
- 서비스 키는 만료일이 있습니다(기본 365일). 만료 전에 PH-CMS 관리 화면에서 새로 발급해 바꿉니다.
- 운영 DB에 실행하기 전에 대상 주소와 계정을 반드시 확인합니다.

## 관리 화면(/admin)

- 로그인: `ADMIN_PASSWORD`. 성공하면 서명된 세션 쿠키(httpOnly, SameSite=Strict, 운영에서는 Secure, 경로 `/admin`, 12시간)를 줍니다. 쿠키에는 PH-CMS 키나 토큰이 들어가지 않습니다. `ADMIN_PASSWORD`나 `ADMIN_SESSION_SECRET`을 바꾸면 모든 세션이 끝납니다. 10분에 5번 틀리면 10분 동안 막힙니다(서버 프로세스 메모리 기준).
- 할 수 있는 일: 토픽 목록·추가·수정(이름, slug, 상태)·발행/비공개·삭제(글이 없는 토픽만), 글 목록·작성·수정(제목, slug, 요약, 토픽, 상태, 본문 text)·발행/비공개·삭제
- 모든 PH-CMS 호출은 서버에서 `PHCMS_SERVICE_KEY`로 합니다. 페이지와 서버 액션마다 세션을 확인하며, 세션이 없으면 데이터를 읽거나 쓰지 않습니다.
- 발행일(`published_at`)은 처음 발행할 때 PH-CMS가 정합니다. 비공개로 돌렸다가 다시 발행해도 바뀌지 않으며, API로 직접 고칠 수 없습니다.
- slug는 채널 안에서 겹칠 수 없습니다. 관리 화면이 저장 전에 확인합니다.
- `/admin`은 robots.txt와 메타 태그로 색인을 막습니다.

### 로컬에서 PH-CMS와 함께 확인하기

1. PH-CMS 저장소에서 core-service를 띄웁니다(DB 마이그레이션 → `pnpm --filter @ph-cms/core-service dev`, `API_PREFIX=/api/v2`, `ENSURE_ADMIN=true`). 자세한 내용은 PH-CMS `packages/core-service/README.md`.
2. 위의 설정 스크립트로 채널을 만들고 서비스 키를 받습니다.
3. `.env.local`에 `PHCMS_API_BASE_URL`, `PHCMS_SERVICE_KEY`, `ADMIN_PASSWORD`, `ADMIN_SESSION_SECRET`을 넣고 `pnpm dev`를 실행한 뒤 `/admin`에 들어갑니다.

```bash
pnpm test
pnpm typecheck
pnpm build
```

공개 경로는 `/`, `/about`, `/projects`, `/posts`, `/posts/[slug]`, `/rss.xml`, `/sitemap.xml`입니다. 관리 경로는 `/admin`입니다. PH-CMS가 관리하는 글 본문은 `text` 필드만 일반 텍스트로 출력하며 HTML/MDX를 실행하지 않습니다.

## 디자인 미리보기와 UI 검사

CMS 주소 없이 `pnpm dev`를 실행하면 예시 글 4개를 표시합니다. 개발 환경에서만 사용하며 색인·RSS·sitemap에서는 제외합니다. CMS 주소가 설정되어 있으면 장애 시 예시 글로 대체하지 않습니다. 운영에서는 `PHCMS_API_BASE_URL`이 필요합니다.

개발 미리보기 서버를 실행한 상태에서 다음 명령으로 라이트/다크 테마, 모바일 메뉴, 검색·필터와 글 상세를 검사합니다.

```bash
pnpm exec playwright install chromium
pnpm test:ui
```

검사 주소의 기본값은 `http://localhost:3000`이며 `TEST_BASE_URL`로 변경할 수 있습니다. 스크린샷은 `artifacts/`에 저장합니다.

- `lib/site.ts`: 사이트명·작성자·설명
- `app/styles/tokens.css`: 테마 색·폭·폰트
- `app/style.css`: 레이아웃과 반응형 규칙
- `app/components/workspace.tsx`: 손그림 SVG 삽화
- `app/posts/post-browser.tsx`: 검색·카테고리 필터
- `app/admin/`: 관리 화면(서버 액션 `actions.ts`, 인증 `auth.ts`, 스타일 `admin.css`)
- `lib/admin-cms.ts`, `lib/admin-session.ts`: 관리용 PH-CMS 호출과 세션
