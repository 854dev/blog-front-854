# 검증 기록 — 2026-10-08

## 통과

- `pnpm install --frozen-lockfile`: 기존 의존성 설치 완료. Playwright 개발 의존성은 로컬 패키지 저장소에서 설치했습니다.
- `pnpm typecheck`: TypeScript 검사 통과.
- `pnpm test`: 공개 글/부모 공개 여부 확인, 상세 비공개·삭제 재확인, 알 수 없는 slug 처리, CMS 503 오류가 예시 콘텐츠로 대체되지 않는지 확인.
- `node --check scripts/check-ui.mjs`: 브라우저 검사 스크립트 구문 검사 통과.
- `pnpm build`: 프로덕션 컴파일, 타입 검사, 정적 페이지 생성 완료.
- 개발 서버의 홈 경로 HTTP 200 응답 확인. 모든 페이지의 브라우저 접속을 검증했다는 의미는 아닙니다.

## 환경 제한으로 미완료

- Playwright/Chromium 실행: 환경의 소켓 권한 제한으로 브라우저 시작 단계에서 종료되었습니다(`Operation not permitted`). 실제 화면 캡처, 시각적 완성도 확인, 모바일/다크·라이트 인터랙션 검증은 완료하지 못했습니다.
- `pnpm audit --prod`: npm registry DNS 조회가 실패했습니다(`EAI_AGAIN`). 보안 감사 결과를 확인하지 못했습니다.
- 별도 ESLint 설정은 기존 프로젝트에도 없었으며 추가하지 않았습니다. 빌드의 lint 단계 표기만으로 ESLint 검증 완료를 주장하지 않습니다.
- 실제 PH-CMS 서버 연결 및 운영 DB 시드는 수행하지 않았습니다. CMS 동작은 기존 API 계약과 fetch 대체 테스트로 확인했습니다.
- 기획 폴더에 다크/라이트 참고 이미지 파일이 없어 이미지 대조는 하지 못했습니다.

## 다시 실행하는 방법

제한 없는 로컬 터미널에서 아래 명령을 실행합니다.

```bash
pnpm dev
# 다른 터미널
pnpm test:ui
pnpm audit --prod
```

Chromium이 없다면 `pnpm exec playwright install chromium`을 먼저 실행합니다. `test:ui`는 CMS 주소 없이 실행한 개발 미리보기를 대상으로 하며, 통과하면 `artifacts/`에 홈 4종과 목록·상세 스크린샷을 남깁니다.
