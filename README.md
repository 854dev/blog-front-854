# 854sw.kr 홈페이지

Next.js 읽기 전용 개인 홈페이지. `blog-front-854-redesign`의 아이보리/차콜 테마, 손그림 삽화와 반응형 화면을 적용했습니다. 블로그 글의 원본은 PH-CMS `854sw-blog` 채널이며 댓글·로컬 MDX는 사용하지 않습니다.

## 실행

Node.js 22.18 이상과 pnpm을 사용합니다. 기본 개발·운영 포트는 기존과 같은 3000입니다.

```bash
pnpm install --frozen-lockfile
PHCMS_API_BASE_URL=http://localhost:8000/api pnpm dev
```

`PHCMS_API_BASE_URL`은 PH-CMS API prefix까지 포함합니다. `SITE_URL`은 sitemap/RSS 절대 링크의 사이트 주소로, 생략하면 `https://854sw.kr`입니다. 운영에서는 반드시 실제 서버 주소를 지정합니다. 서버 측 요청만 수행하며 브라우저에는 API 서버 주소나 인증정보를 노출하지 않습니다. `/posts` 목록과 상세는 매번 공개 API를 조회하여 비공개·삭제된 글이 오래된 캐시로 노출되지 않게 합니다. PH-CMS가 느리거나 다운되면 안전한 오류 화면을 표시합니다.

PH-CMS 저장소에서 마이그레이션을 먼저 적용한 뒤 `pnpm db:setup:blog -- --owner-uid <기존 사용자 UID> --env-file <설정 파일 경로>`로 시드합니다. 대상 DB와 사용자 UID를 반드시 확인하세요. 스크립트는 기존 채널을 덮어쓰지 않습니다. 실제 DB 시드 실행은 별도 운영 절차에서 수행합니다.

```bash
pnpm test
pnpm typecheck
pnpm build
```

공개 경로는 `/`, `/about`, `/projects`, `/posts`, `/posts/[slug]`, `/rss.xml`, `/sitemap.xml`입니다. PH-CMS가 관리하는 글 본문은 `text` 필드만 일반 텍스트로 출력하며 HTML/MDX를 실행하지 않습니다.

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
