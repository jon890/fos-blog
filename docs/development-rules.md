# 개발 규칙

코드를 쓰거나 리뷰할 때 여러 기능이 함께 지키는 규칙을 모은다.
폴더와 의존 방향은 [코드 아키텍처](./code-architecture.md), 스키마를 바꾸는 절차는 [데이터 스키마](./data-schema.md#스키마-변경과-마이그레이션)를 따른다.

## 코드 작성과 테스트

TypeScript strict와 `@/*` 경로 별칭을 유지한다.
컴파일 설정은 [tsconfig.json](../tsconfig.json), lint 규칙과 적용 파일은 [oxlint.config.mts](../oxlint.config.mts), 포맷과 제외 파일은 [.oxfmtrc.json](../.oxfmtrc.json)을 따른다.

설정 변경도 리뷰 대상으로 삼으며, 현재 검사가 통과했다는 이유만으로 규칙 유지가 보장되지는 않는다.

의존성을 변경할 때 `package.json`과 `pnpm-lock.yaml`은 같은 커밋에 둔다.
스키마 변경은 [마이그레이션 절차](./data-schema.md#스키마-변경과-마이그레이션)를 따른다.

컴포넌트는 이름 있는 export를 기본으로 한다.
Next.js가 default export를 요구하는 페이지와 레이아웃 등은 프레임워크 계약을 따른다.
파일과 컴포넌트의 이름은 [이름 규칙](./code-architecture.md#이름-규칙)에 있다.

화면에 날짜를 보일 때는 [date-utils](../src/lib/date-utils.ts)의 `formatDate`와 `DISPLAY_TIME_ZONE`을 써서 한국 시간으로 맞춘다.
`getFullYear()`처럼 실행 환경의 시간대를 따르는 함수로 날짜를 만들지 않는다.
구조화 데이터, sitemap, RSS처럼 검색 엔진과 구독 도구가 읽는 시각은 UTC를 유지한다.

Tailwind 탐색 범위는 [globals.css](../src/app/globals.css)의 `@source`가 정한다.
이미 등록된 패턴 밖에 Tailwind class를 추가할 때 탐색 경로를 등록한다.

테스트는 대상 코드와 가까운 `*.test.ts` 또는 `*.test.tsx`에 둔다.
실행 설정은 [vitest.config.ts](../vitest.config.ts)를 따른다.
DOM 테스트는 파일 상단에 `// @vitest-environment jsdom`을 선언해 기본 Node 환경과 격리한다.

### 실제 MySQL을 쓰는 테스트

기본 `pnpm test`는 실제 DB 테스트를 건너뛴다. DB 동작을 바꾸면 `RUN_DB_TESTS=1`로 실행한다.
명령은 [README](../README.md#유용한-명령어)에 있다.

- `TEST_DATABASE_URL`에 검증용 DB를 지정한다. 일반 `DATABASE_URL`을 대신 쓰지 않는다.
  허용하는 호스트와 DB 이름은 [test-utils](../src/infra/db/test-utils.ts)가 검사한다.
- 테스트는 자기가 만든 데이터만 정리한다.
- 접속 설정이 없어 실행하지 못했으면 통과가 아니라 검증하지 못한 것으로 보고한다.

## 로깅과 오류

- 서버 코드는 `@/lib/logger`의 자식 로거를 사용한다.
  오류 로그에는 `component`, `operation`, 관련 도메인 값과 `err`를 남긴다.
- 알 수 없는 오류는 `error instanceof Error ? error : new Error(String(error))`로 정규화해 기록한다.
- 클라이언트 컴포넌트는 서버 전용 pino와 `@/lib/logger`를 import하지 않는다.
  실패는 UI로 알리고 catch 블록의 개발 진단에는 `console.error`만 사용한다.
- 본문 조회 실패와 관련 글 같은 보조 기능 실패를 구분한다.

오류 응답과 로그에 토큰, 비밀번호, DB 연결 문자열을 넣지 않는다.
DB 연결의 SQL 로그는 꺼 둔다. SQL의 값에 댓글 비밀번호와 방문자 IP의 해시가 들어 있다.

## 요청 보호

- `src/proxy.ts`는 요청 제한을 먼저 적용한다.
- `Next-Action` 헤더가 Next의 서버 액션 ID 모양(42자 소문자 16진수)이 아닌 POST는 400으로 돌려보낸다.
  외부 스캐너의 요청이 Next 에러 로그와 운영 알림을 만들지 않게 하려는 것이다.
- `src/proxy.ts`는 `/api` 요청에 실행되지 않는다. 인증이 필요한 API는 Route Handler가 직접 확인한다.
- 방문은 홈과 글 화면이 열린 뒤 브라우저가 `POST /api/visit`으로 알린다. 이유는 [ADR-041](./adr/041-visit-on-open.md)에 있다. 이 API는 다음 순서로 처리한다.
  1. proxy와 같은 한도로 요청을 제한한다. 카운터는 페이지 요청과 따로 센다.
  2. 다른 사이트가 방문자의 브라우저로 보낸 요청은 403으로 거절한다.
  3. 홈이거나 DB에 있는 글이면 기록한다. 그 밖의 주소와 300자를 넘는 주소는 기록하지 않고 204로 답한다. 길이는 인코딩한 주소로 잰다.
- 요청 제한과 방문 기록은 클라이언트 IP를 같은 함수로 읽는다. 운영 프록시가 넣는 `x-real-ip`가 먼저다. `x-forwarded-for`의 앞쪽 값은 방문자가 꾸밀 수 있다.
  방문 기록에는 IP의 해시만 저장한다.
- 댓글 비밀번호는 평문으로 저장하지 않는다.
- 외부 HTML은 마크다운 sanitize 경계를 통과해야 한다.

## 캐시와 갱신

갱신 주기는 다음 값과 규칙을 따른다.

- 페이지, RSS, 공유 이미지는 각 파일의 `revalidate` 값을 사용한다.
- 이미지는 DB 없이 빌드하므로 빌드가 미리 그린 화면에는 글이 없다.
  `pnpm build`가 끝에서 [drop-build-prerender](../scripts/drop-build-prerender.ts)로 그 화면을 모두 지우고, 서버가 첫 요청 때 화면을 만들어 캐시한다.
  DB를 읽는 화면은 [isBuildPrerender](../src/lib/build-prerender.ts)로 빌드 중인지 확인해 조회를 건너뛴다.
- sitemap은 DB 없는 이미지 빌드에서 만들지 않고 요청 때 만들어 60초 동안 캐시한다.
  다시 만들 때 조회가 실패하면 이전 결과를 계속 내보내고, 캐시가 없으면 500으로 응답한다.
  담는 날짜와 글은 [사이트맵의 날짜와 글](#사이트맵의-날짜와-글)을 따른다.
- 운영 배포에 Vercel 전용 기능을 전제하지 않는다.

조회가 실패했을 때는 다음과 같이 응답한다.

- 화면에 필요한 조회가 실패하면 빈 값으로 바꾸지 않고 오류를 던진다.
  캐시가 있으면 이전 화면을 계속 보여주고, 없으면 500으로 응답한다.
  실제로 글이나 용어가 없을 때만 빈 상태 안내를 표시한다.
- 없는 글, 카테고리, 시리즈, 태그는 404로 응답한다. 화면은 [MissingPage](../src/app/missing-page.tsx)를 돌려준다. 이유는 [없는 주소와 오류](./design.md#없는-주소와-오류)에 있다.
  조회 실패는 404로 바꾸지 않고 위와 같이 오류를 던진다.
  색인 정책과 이유는 [ADR-039](./adr/039-missing-vs-lookup-failure-indexing.md)에 있다.
  404 응답에는 canonical을 내지 않는다. 화면의 메타데이터에서 `alternates`를 `null`로 비우지 않으면 레이아웃의 값이 남아 없는 주소가 홈을 가리킨다.
- 글과 카테고리별 공유 이미지(`/api/og/posts`, `/api/og/category`)는 요청마다 만든다.
  조회가 실패하면 대체 이미지 대신 503과 `Cache-Control: no-store`로 응답한다.
  메신저는 200으로 받은 이미지를 캐시 머리말과 무관하게 자체 보관할 수 있기 때문이다.
  글이 실제로 없을 때만 200으로 기본 이미지를 보낸다.

글이 바뀐 뒤에는 다음 규칙으로 캐시를 맞춘다.

- 동기화가 글을 추가, 수정, 비활성화하면 `/api/sync`가 전체 페이지와 sitemap의 캐시를 비운다.
  글은 목록과 주제별 글 수, 관련 글에도 나오기 때문이다.
  글을 바꾼 뒤 동기화가 실패해도 비우고, 바꾼 글이 없으면 비우지 않는다.
- 조회수, 파생 필드 보정, 폴더 README처럼 글 변경이 없는 갱신은 해당 경로의 갱신 주기 안에서 반영한다.

## 사이트맵의 날짜와 글

검색엔진은 날짜가 실제와 다르면 그 사이트의 날짜를 믿지 않으므로, 사이트맵을 만든 시각을 날짜로 쓰지 않는다.

| 화면 | `lastModified` |
| --- | --- |
| 글 | 그 글의 `updated_at` |
| 카테고리와 하위 폴더 | 그 화면이 보여 주는 글 가운데 가장 늦은 `updated_at`. 하위 폴더의 글과, frontmatter `categories`에 그 폴더를 적은 다른 폴더의 글을 포함하고, [목록에서 빼는 글](./features/post-list-browsing/design.md#목록에서-빼는-글)은 뺀다 |
| 홈, 전체 카테고리 | 모든 활성 글 가운데 가장 늦은 `updated_at` |
| 소개, 개인정보 처리방침, 문의, 용어 사전 | 넣지 않는다 |

- 글이 없거나 날짜를 읽지 못하면 `lastModified`를 넣지 않는다.
- frontmatter가 `index: false`인 글은 사이트맵에서 뺀다. 판정은 [markdown](../src/lib/markdown.ts)의 `isPostIndexable`이 한다.
  저장된 원문을 읽지 못하면 넣는다. RSS, 글 목록, 카테고리의 날짜와 글 수에는 그대로 포함한다.
- 등록된 용어가 없으면 용어 사전을 뺀다.
- 색인하지 않는 카테고리를 뺀다. 기준은 [얇은 카테고리](./pages/category-detail.md#얇은-카테고리)에 있다.
- 글의 `updated_at`을 정하는 규칙은 [글 날짜](./features/content-sync/design.md#글-날짜)에 있다.

## 크롤링 허용 범위

[robots.txt](../src/app/robots.ts)는 `/api/`만 막는다.

- 공유 이미지가 있는 `/api/og/`는 연다. 막으면 검색 결과와 공유 화면에 이미지가 나오지 않을 수 있다.
- `/_next/`를 막지 않는다. 화면의 CSS와 JS, 줄인 이미지가 여기에 있어, 막으면 검색엔진이 화면을 방문자와 다르게 본다.

## 대표 주소

블로그의 대표 주소는 `https://blog.fosworld.co.kr` 하나다.
같은 글이 여러 도메인에서 열리면 검색엔진이 중복 페이지로 보고 크롤링 횟수를 나눠 쓰므로, 다른 도메인으로 열어도 canonical은 대표 주소를 가리켜야 한다.
루트 도메인을 대표로 삼아도 기술적으로는 같다. `blog.` 이름을 블로그의 브랜드로 쓰려고 이 주소를 골랐다.

canonical, sitemap, RSS, 공유 이미지, 구조화 데이터의 주소는 `NEXT_PUBLIC_SITE_URL`로 만든다.
요청의 호스트를 쓰거나 화면과 라우트에 도메인을 직접 적지 않는다. 기본값은 [env.ts](../src/env.ts)와 이미지 빌드가 쓰는 [Dockerfile](../Dockerfile)에 있으니 함께 바꾼다.

루트 도메인 `fosworld.co.kr`은 `/ads.txt`만 직접 응답하고 나머지는 대표 주소로 301 리디렉션한다(사용자 결정 2026-12-25).
애드센스는 루트 도메인으로만 심사를 신청할 수 있고, 리디렉션하던 상태에서 한 번 거절됐다. 거절의 원인으로 확인된 것은 아니지만, 심사를 다시 받을 때는 리디렉션을 끄고 같은 내용을 보여준 뒤 신청한다.

카테고리 주소의 대표 표기는 [카테고리 상세](./pages/category-detail.md#대표-url)에 있다.

## 변경 규칙

- 새 페이지를 추가하면 대응하는 `docs/pages/*.md`를 함께 만든다.
- 새 페이지와 Route Handler도 [직접 조회와 서비스 위임](./code-architecture.md#직접-조회와-서비스-위임)의 기준을 따른다.
- 스키마 변경은 Drizzle 마이그레이션을 함께 커밋한다.
  필드의 뜻은 스키마 정의의 주석에 적고, 정의 파일이 늘거나 줄면 `docs/data-schema.md`의 목차를 맞춘다.
- 기술이나 구조를 고른 결정은 [ADR](./adr/README.md)에 이유와 기각한 대안을 남긴다.
  기능 규칙과 그 이유는 `docs/features/`, 화면 규칙은 `docs/pages/`에 적는다.
- 구현 함수와 응답 필드의 상세 목록을 공통 문서에 복사하지 않는다.
