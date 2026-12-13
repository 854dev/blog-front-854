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
PHCMS_API_BASE_URL=http://localhost:8000/api/v2 PHCMS_ADMIN_EMAIL=<관리자> PHCMS_ADMIN_PASSWORD=<비밀번호> node scripts/setup-phcms.mjs
```

- 위 계정 값은 최초 채널 준비용 명령에만 사용합니다. 운영 서버 환경변수에 관리자 비밀번호를 저장하지 않습니다.
- 정책에 `readBoundaryTypes: ["topic"]`을 넣어 비공개 토픽의 하위 글도 공개 API에서 숨깁니다. 기존 채널은 덮어쓰지 않고 정책 누락을 경고합니다.
- 운영 DB에 실행하기 전에 대상 주소와 계정을 확인합니다.

## 관리 화면(/admin)

- PH-CMS 시스템 관리자 이메일·비밀번호로 로그인합니다. Next 서버가 `/auth/admin/login`을 호출하며 인증정보나 토큰을 클라이언트 JavaScript에 반환하지 않습니다.
- access JWT(15분)·refresh JWT(7일)를 HttpOnly, SameSite=Strict, Secure(운영), Path=/admin 쿠키에 저장합니다. 로그인·콘텐츠 쓰기·업로드 전에 `/auth/me`로 현재 `admin` 역할과 `active` 상태를 검증합니다.
- 401인 경우만 refresh를 한 번 시도합니다. 서버 액션·Route Handler에서만 쿠키를 갱신하며, 페이지에서 만료를 발견하면 `/admin/refresh`가 같은 출처의 POST `/admin/api/auth/refresh`로 갱신합니다. 401·403 갱신 실패는 재로그인이 필요합니다. 네트워크 장애·CMS 5xx에는 쿠키를 보존하고 503을 반환합니다.
- 로그아웃은 블로그 쿠키를 먼저 삭제하고 CMS 로그아웃을 시도합니다. CMS는 JWT 취소 목록이 없어 이미 유출된 토큰은 만료 전까지 유효할 수 있습니다.
- 운영 환경변수는 `PHCMS_API_BASE_URL`, `SITE_URL` 두 개입니다. 이전 서비스 키·고정 로그인 비밀번호·세션 서명 키는 사용하지 않습니다. 사용하지 않는 기존 서비스 키는 CMS에서 폐기하세요.
- 시스템 관리자 JWT는 기존 작성자의 초안·비공개 글도 관리할 수 있어 소유권 이관이 필요 없습니다. 공개 페이지는 JWT 없이 조회합니다.
- `/admin`은 robots.txt·메타 태그로 색인을 막고 공개 페이지 캐시와 분리합니다. 발행일은 CMS가 처음 발행할 때 정하며 slug는 채널 내 중복될 수 없습니다.

### 이미지 업로드

- 편집기 이미지 버튼에서 JPEG·PNG·WebP·GIF, **0바이트 초과 4MB 이하** 파일을 선택합니다. 브라우저에서 먼저 검사해 초과 파일은 전송하지 않습니다.
- `/admin/api/media/upload`는 동일 Origin과 현재 관리자 JWT를 확인하고 크기·MIME·파일 시그니처를 다시 검사합니다. 본문을 스트리밍으로 제한해 Content-Length 없는 요청도 4MB를 넘으면 거절합니다.
- 서버가 CMS 업로드 티켓을 받은 뒤 서명 URL로 원본 바이트를 PUT합니다(운영은 HTTPS, 개발에서는 HTTP도 허용). 성공한 경우에만 미디어 UID와 공개 URL을 반환합니다. 브라우저에는 JWT나 업로드 티켓을 보내지 않습니다. S3 브라우저 CORS 설정은 필요하지 않습니다.
- 업로드 중에는 글 저장을 막습니다. 글 저장 시 기존 첨부 UID와 블록의 새 이미지 UID를 함께 전달합니다. 파일을 업로드한 뒤 글을 저장하지 않으면 CMS의 미연결 미디어로 남습니다.
- 실제 파일 저장은 공개 URL을 사용하므로 글 비공개 전환이 파일 URL 접근을 차단하지 않습니다. 파일 시그니처 검사는 완전한 이미지 디코딩·악성 파일 검사를 대신하지 않습니다.

### 로컬 확인

PH-CMS의 DB 마이그레이션과 core-service 기동 후 `.env.local`의 API 주소를 채우고 `pnpm dev`에서 `/admin/login`으로 접속합니다.

```bash
pnpm test
pnpm typecheck
```

실행 중인 개발 서버의 `.next`를 덮어쓰지 않도록 이 작업에서는 `pnpm build`를 실행하지 않습니다.

공개 경로는 `/`, `/about`, `/projects`, `/posts`, `/posts/[slug]`, `/<topic>`, `/rss.xml`, `/sitemap.xml`입니다.

## 토픽 설정과 주소

토픽의 `detail.attributes`에 아래 키를 씁니다. 관리 화면은 저장할 때 이 키만 바꾸고 다른 키는 그대로 둡니다(PH-CMS는 attributes를 통째로 바꾸므로 읽고 합쳐서 보냅니다).

| 키 | 값 | 기본 |
| --- | --- | --- |
| `showInNav` | 메뉴에 표시 | `false` |
| `displayMode` | `list`(글 목록) / `single`(글 하나의 본문). 모르는 값은 `list` | `list` |
| `navLabel` | 메뉴 이름(20자 이하). 없으면 토픽 이름 | 없음 |

메뉴 순서는 토픽의 `sort_order`입니다. 메뉴는 홈·글 다음에 토픽을 최대 4개, 그 뒤에 정적 프로젝트·소개를 붙입니다.

- `/<slug>`: list 토픽은 글 목록(태그 필터 포함), single 토픽은 하위 발행 글 하나의 본문. single에 글이 없으면 404이고 메뉴에도 안 나옵니다. 글이 여럿이면 `sort_order`가 낮은 글, 같으면 최근 글을 보여 주고 관리 화면에 경고를 띄웁니다.
- single 토픽의 글은 `/posts` 목록·검색·RSS·홈에서 빠지고, `/posts/<글 slug>`는 `/<토픽 slug>`로 옮겨 줍니다.
- slug가 `about`·`projects`인 발행된 single 토픽이 있으면 `/about`·`/projects`가 그 글을 보여 줍니다. 없거나 CMS를 읽지 못하면 기존 정적 화면을 보여 줍니다.
- `admin`, `posts`, `api`, `rss`, `sitemap`, `robots`, `icon`은 토픽 slug로 쓸 수 없습니다.
- 글 목록과 토픽 페이지는 범위 안 글의 태그를 모아 필터 버튼으로 보여 주고, 선택 상태는 `?topic=`·`?tag=` 주소에 남습니다.

## 블록 본문

- 글 본문은 PH-CMS `content_blocks`(richText, image, video, linkPreview)를 우선 보여 주고, 없으면 `detail.text`를 보여 줍니다.
- 변환은 `lib/blocks.ts`(순수 함수, 테스트 있음)가 하고, React는 그 결과만 그립니다. HTML 문자열을 넣지 않습니다(`dangerouslySetInnerHTML` 없음). 본문 h1은 h2로 낮추고, 링크는 http·https·mailto만 남기며 외부 링크에 `rel="noopener noreferrer nofollow"`를 붙입니다. 이미지는 `detail.media_attachments`의 주소를 쓰고 없으면 `GET /media/:uid`로 찾습니다. YouTube는 youtube-nocookie로 넣고, 링크 카드는 외부 이미지를 쓰지 않습니다.
- 관리 화면 편집기는 PH-CMS admin-ui의 `ContentBlocksEditor`·`contentBlockAdapter`·`content-block.schema`를 옮겨 온 Tiptap 편집기입니다(`app/admin/blocks-editor.tsx`, `lib/content-block-*.ts`). 문단·제목·목록·인용·코드·링크, YouTube, 링크 카드를 편집할 수 있습니다. 이미 있는 이미지·동영상 블록은 그대로 보존합니다.
- 저장할 때 블록을 평문으로 바꿔 `detail.text`에도 넣습니다. text만 있던 글은 편집기에서 문단으로 열리고, 저장하면 블록으로 바뀝니다.
- 이미지는 관리 화면에서 업로드할 수 있습니다. 동영상 파일 업로드와 링크 미리보기 자동 채우기는 아직 지원하지 않으며, 링크 카드는 URL과 제목을 직접 넣습니다.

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
