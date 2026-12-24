# 관리자 인증 설계

요구사항은 [스펙](./spec.md), HTTP 진입점과 응답은 [학습자료 HTTP 계약](../../api/study-library.md#공통-관리자-인증-api)에 있다.
테이블과 필드의 뜻은 [인증 스키마](../../../src/infra/db/schema/auth.ts)의 주석이 설명한다.

## 요구사항 연결

| ID | 해결 방법 |
| --- | --- |
| REQ1, REQ2 | [허용 계정 판정](#허용-계정-판정)이 GitHub 계정 번호 하나만 통과시킨다 |
| REQ3 | 기능을 설정으로 끄고 Route Handler가 허용한 네 경로만 전달한다 |
| REQ4 | [세션과 매 요청 재검증](#세션과-매-요청-재검증)이 DB 세션과 계정을 요청마다 읽는다 |
| REQ5 | [로그인과 세션 흐름](#로그인과-세션-흐름)이 만료, 장애, 취소를 다른 화면으로 보낸다 |
| REQ6 | 요청의 Origin을 설정한 주소와 비교하고 복귀 주소를 관리자 경로로 제한한다 |
| REQ7 | 세션 행을 먼저 지우고 쿠키를 정리한다 |
| REQ8 | Bearer 헤더가 있으면 서비스 인증만 하고 세션 인증으로 넘어가지 않는다 |
| REQ9 | [환경 설정과 자격증명 부재](#환경-설정과-자격증명-부재)의 규칙으로 초기화를 늦춘다 |
| REQ10 | [공개 레이아웃 분리](#공개-레이아웃-분리)가 공개 장식과 광고를 공개 화면에만 둔다 |

## 책임과 경계

| 위치 | 책임 |
| --- | --- |
| `src/lib/admin/` | 인증 라이브러리 설정, 허용 계정 판정, 세션 재검증, 브라우저의 로그인과 로그아웃 호출 |
| `src/lib/study/auth.ts` | 관리자 세션과 수집기 토큰을 서로 다른 주체로 판정하고 API 권한과 브라우저 쓰기의 Origin을 확인한다 |
| `src/app/api/auth/` | 허용한 인증 경로만 라이브러리로 전달한다 |
| `src/app/admin/` | 로그인 화면, 보호 레이아웃, 관리자 홈과 장애 안내. 오류 원문은 표시하지 않는다 |
| `src/components/admin/` | 로그인 버튼, 관리자 메뉴, 로그아웃 버튼 |

기존 코드는 아래 범위에서 다시 쓴다.

| 확인한 코드 | 재사용 범위 | 부수 효과와 대응 |
| --- | --- | --- |
| [DB 연결](../../../src/infra/db/index.ts) | MySQL 연결과 Drizzle | SQL parameter 로그를 꺼 개인 정보가 기록되지 않게 한다 |
| [루트 레이아웃](../../../src/app/layout.tsx) | 테마, 글꼴과 알림 | 공개 장식과 광고는 `(blog)/layout.tsx`에서만 제공한다 |
| [Proxy](../../../src/proxy.ts) | Next.js 16 진입점 유지 | API는 matcher에서 빠지므로 Handler가 직접 인증한다 |
| [방문 기록](../../../src/middleware/visit.ts) | 공개 글 동작 유지 | 관리자 경로를 방문 집계에 넣지 않는다 |
| [환경 계약](../../../src/env.ts) | Zod 기반 서버 설정 | 인증 정보는 서버 설정으로만 추가한다 |

### 공개 레이아웃 분리

공개 화면은 `(blog)` route group에서 광고 스크립트와 공개 Header, Sidebar, Footer를 렌더링한다.
루트에는 html과 body, 공통 글꼴, 테마, Toaster만 둔다.

관리자 페이지는 `admin/(protected)/layout.tsx`에서 공통 인증과 제목, 로그아웃을 조합한다.
로그인 페이지는 `(protected)` 밖에 두어 리디렉션이 반복되지 않게 한다.

각 페이지와 API도 서버에서 권한을 확인한다. 레이아웃의 이전 렌더 결과를 인증 근거로 다시 쓰지 않는다.

- 루트 404의 metadata에는 noindex, nofollow와 빈 OG, Twitter 이미지를 적는다.
  관리자 오류 응답이 공개 이미지를 물려받지 않게 하려는 것이다.
- 관리자 metadata는 noindex를 적고 공개 canonical과 OG 이미지 상속을 제거한다.
- 공개 화면의 자리를 옮길 때는 옮기기 전에 각 URL, canonical, robots와 광고 요소를 기록하고 옮긴 뒤 같은 값인지 검사한다.
- 관리자 컴포넌트에 Tailwind class를 더하면 `src/app/globals.css`의 `@source`가 그 폴더를 포함하는지 확인한다.

파일을 둘 자리는 [코드 아키텍처](../../code-architecture.md#새-파일을-둘-자리)에 있다.

## 인터페이스와 데이터

### 허용 계정 판정

권한 기준은 GitHub의 변경되지 않는 numeric user ID 하나다.
`ADMIN_GITHUB_USER_ID`는 `[1-9][0-9]*` 형식의 문자열 하나만 받으며 빈 값과 쉼표 목록은 허용하지 않는다.
GitHub 사용자명, 이메일, 조직명과 첫 사용자 여부는 권한 근거로 쓰지 않는다.

`user.validateUserInfo`의 입력은 `{user, source}`이며 허용은 반환값 없음, 거절은 `{error}`다.
`source.action`은 `create-user`, `link-account`, `sign-in`이다.

원본 GitHub ID는 `source.oauth.profile.id`에서 읽는다.
`user.id`는 로컬 사용자 ID일 수 있으므로 비교하지 않는다.
이 계약은 [공식 callback 설명](https://better-auth.com/docs/concepts/users-accounts#callbacks)과 배포 타입에서 함께 확인했다.

판정 순서는 다음과 같다.

1. `source.method !== "oauth"` 또는 `source.oauth.providerId !== "github"`이면 거절한다.
2. `source.action === "link-account"`이면 허용 ID라도 거절한다.
3. profile.id가 안전 범위의 양의 정수이면 10진 문자열로 바꾼다. 이미 문자열이면 같은 숫자 형식인지 검사한다.
4. 누락, 비정수, 안전 범위 밖 number와 현재 환경 ID 불일치는 `admin_account_not_allowed`로 거절한다.
5. 허용 ID의 신규 생성과 재로그인만 통과시킨다. 실제 ID를 오류, 로그, 문서에 넣지 않는다.

`socialProviders`에는 github만 등록하고 `emailAndPassword.enabled: false`, `account.accountLinking.enabled: false`를 명시한다.
`user.changeEmail.enabled`, `user.deleteUser.enabled`도 false로 유지하고 관리자 plugin을 설치하지 않는다.

신규 가입을 통째로 끄면 본인의 최초 OAuth 계정도 생성되지 않으므로 생성 자체는 위 hook으로 제한한다.
UI를 숨기는 것에 그치지 않고 노출 endpoint를 제한한다.

### 세션과 매 요청 재검증

세션은 MySQL에 저장하고 쿠키에는 라이브러리가 만든 opaque token을 사용한다.
정책은 `expiresIn: 604800`, `disableSessionRefresh: true`, `cookieCache.enabled: false`다.

로그인 뒤 7일이 지나면 다시 GitHub 인증을 하며 활동으로 유효기간을 늘리지 않는다.
이 설정은 [공식 세션 관리](https://better-auth.com/docs/concepts/session-management)의 옵션을 사용한다.

`auth.api.getSession({headers, query:{disableCookieCache:true}})`로 DB 세션을 확인한다.
그다음 그 userId의 GitHub accountId를 읽어 현재 `ADMIN_GITHUB_USER_ID`와 비교한다.

이 검사를 protected layout, 각 관리자 page, 관리자용 API가 모두 호출한다.
Proxy, RSC 캐시, 클라이언트 상태나 오래된 layout 결과를 권한 근거로 사용하지 않는다.

브라우저 쿠키는 HttpOnly, SameSite=Lax, Path=/이다. 운영 HTTPS에서 Secure를 강제하고 Domain 공유를 켜지 않는다.
로컬 HTTP 개발에서만 Secure 예외를 허용하며 실제 운영값으로 로컬 테스트하지 않는다.

### 저장 계약

Better Auth의 `user`, `session`, `account`, `verification` 모델을 adapter의 schema 객체에 명시적으로 연결한다.
Drizzle 속성은 공식 camelCase 모델명을 유지하고 실제 SQL 컬럼은 snake_case로 매핑한다.
모델 구성은 [Better Auth 공식 DB 계약](https://better-auth.com/docs/concepts/database)을 따른다.

실제 GitHub numeric ID는 `auth_account.accountId` 문자열로 저장하며 로컬 `auth_user.id`와 구분한다.
GitHub ID를 환경 설정에서 DB 사용자 PK로 복사하거나 숫자 자동 증가로 치환하지 않는다.

계정 삭제 기능은 노출하지 않는다. 인증 사용자 행을 삭제하면 session과 account만 함께 삭제된다.
학습자료의 소유자에는 인증 테이블로 가는 FK를 두지 않아 로그인 계정 설정이 바뀌어도 자료를 지우지 않는다.

기존 Drizzle 마이그레이션 체계로 생성하고 적용하며 Better Auth의 직접 DB migrate는 사용하지 않는다.
[공통 마이그레이션 절차](../../data-schema.md#스키마-변경과-마이그레이션)에 따라 재실행, FK와 세션 철회를 검증한다.
운영 DB 적용과 데이터 정리는 별도 승인 작업이다.

### 환경 설정과 자격증명 부재

| 서버 환경 변수 | 용도와 검증 |
| --- | --- |
| `BETTER_AUTH_URL` | 한 개의 origin. 운영은 HTTPS, 로컬 개발은 loopback HTTP 허용 |
| `BETTER_AUTH_SECRET` | 최소 32바이트 난수. 세션 서명용 서버 비밀값 |
| `GITHUB_CLIENT_ID` | 관리자 OAuth App client ID |
| `GITHUB_CLIENT_SECRET` | 관리자 OAuth App secret |
| `ADMIN_GITHUB_USER_ID` | 허용할 GitHub numeric ID 문자열 하나 |
| `STUDY_SERVICE_TOKEN` | career-os(자료를 모으고 추천하는 별도 저장소) 전용 Bearer. 최소 32바이트 난수이며 관리자 로그인에서 사용 금지 |

관리자 env는 서버 스키마에 선택 문자열로 선언하고, 형식과 완전성, DB 설정은 인증을 초기화할 때 검증한다.
빌드가 인증 모듈 import만으로 운영 DB에 접속하지 않도록 초기화를 지연한다.

아무 값도 없으면 공개 블로그는 계속 동작하고 관리자 기능은 설정 필요 안내, 인증 요청은 `503`이다.
부분 설정이나 잘못된 값은 관리자 인증을 허용하지 않는다.
study API는 관리자 인증 설정 부재를 `503`, 서비스 토큰 부재를 `401`로 처리한다.

설정 변경은 새 환경으로 재시작한 인스턴스부터 적용된다. 변경 전 프로세스에 새 env가 자동 전파된다고 가정하지 않는다.
`.env.example`에는 설명과 빈 자리만 두고 실제 계정, 호스트, secret은 기록하지 않는다.

### 로그인과 세션 흐름

```mermaid
flowchart TD
    A[admin 경로 요청] --> B{서버 세션 확인}
    B -->|유효한 본인| C[관리자 홈 또는 요청한 공부 화면]
    B -->|없음 또는 만료| D[admin/login]
    B -->|조회 장애| E[오류와 재시도]
    D --> F[GitHub 인증]
    F --> G{validateUserInfo에서 numeric ID 확인}
    G -->|허용| H[관리자 세션 발급]
    H --> C
    G -->|취소 또는 실패| D
    G -->|다른 계정| I[관리자 권한 없음]
    C --> J[로그아웃 요청]
    J --> K{서버 세션 철회}
    K -->|성공| D
    K -->|실패| L[로그아웃 실패와 재시도]
```

- 로그인 뒤 복귀 주소는 같은 origin의 `/admin` 하위 경로만 허용하고 나머지는 `/admin`으로 대체한다.
- `/admin/login`은 세션을 요구하지 않으며 이미 로그인한 관리자는 `/admin`으로 이동한다.
- 로그인과 callback 경로는 인증을 시작하는 공개 진입점이지만 공부 데이터는 반환하지 않는다.
- 모든 관리자 화면에는 광고, 방문 통계, 공개 색인과 외부 자료 이미지 자동 로드를 적용하지 않는다.

| 화면 | 정보와 조작 | 실패 상태 |
| --- | --- | --- |
| `/admin/login` | 관리자 로그인 버튼과 실패 안내 | 취소, 인증 제공자 장애, 허용하지 않은 계정을 구분하고 다시 시도하게 한다 |
| `/admin` | 본인 계정, 공부 메뉴, 로그아웃 | 세션이 없으면 로그인으로 이동하고 세션 조회 장애는 오류로 표시한다 |

관리자 메뉴의 `공부`, `추천 이력`, `이력 가져오기`는 각 화면으로 가는 링크다. 계정 표시는 읽기 전용이다.

## 실패와 일관성

- DB 장애는 세션 없음으로 처리하지 않고 page 오류 또는 API `503`으로 알린다.
  로그인 실패와 세션 조회 장애를 구분하고 장애를 익명 정상 화면으로 바꾸지 않는다.
- 허용 계정 설정이 바뀌거나 account 행이 사라지면 남은 유효기간과 관계없이 다음 요청에서 `403`으로 거절한다.
  다른 탭에서 세션이 철회된 경우도 다음 서버 요청부터 거절한다.
- 로그아웃은 Route에서 세션 행 삭제를 먼저 확정한 뒤 라이브러리로 쿠키를 정리한다.
  Better Auth 1.7.25의 `dist/api/routes/sign-out.mjs`는 세션 행을 삭제하지 않고 쿠키만 정리하기 때문이다.
  이 순서는 DB 장애를 로그아웃 성공으로 표시하지 않기 위한 것이다.
- 다른 기기의 세션을 끊으려면 운영 작업으로 해당 세션을 철회한다. 관리자 화면에는 이 기능이 없다.
- OAuth token은 필요한 인증 처리 외에 쓰거나 응답하지 않는다. 인증 logger에도 토큰과 프로필 원문을 전달하지 않는다.

## 검증 전략

인증 생성 함수 `createAdminAuth(db, config)`는 DB와 검증된 설정을 받아 테스트 DB로도 구성할 수 있다.
운영 진입점은 서버 env와 기존 DB 팩터리로만 생성하며 인증 우회 플래그나 테스트 전용 HTTP endpoint를 넣지 않는다.

`src/infra/db/test-utils.ts`는 `TEST_DATABASE_URL`의 loopback 호스트와 `fos_blog_test_`로 시작하는 DB 이름을 검사한다.
검증용 MySQL에만 마이그레이션을 적용하고 테스트가 만든 데이터만 정리한다.
일반 `DATABASE_URL`을 테스트 쓰기에 대신 사용하지 않는다.

기본 `pnpm test`는 실제 DB 테스트를 건너뛸 수 있다. DB 동작을 바꾸면 `RUN_DB_TESTS=1`로 명시적으로 실행한다.
설정이 없으면 성공으로 건너뛰지 않고 검증 불가로 보고한다.
로그아웃의 삭제 실패도 실제 MySQL 테스트로 확인한다.

브라우저 검증은 격리 DB에 발급한 정상 테스트 세션을 사용하고 실제 운영 계정과 secret을 fixture에 기록하지 않는다.
테스트 배치와 환경은 [코드 작성과 테스트](../../development-rules.md#코드-작성과-테스트)를 따른다.

### 버전과 공식 근거

2026-09-07에 npm registry의 latest와 배포 tarball의 타입, 실행 코드를 확인했다.
2026-11-17 의존성 보안 갱신에서 Better Auth 최신 1.x 패치, 직접 의존성 범위 안의 갱신, 필요한 전이 의존성 보정이 승인됐다.
아래 버전을 기준으로 고정하고 실행할 때 lockfile의 실제 해석 버전을 함께 검사한다.

| 대상 | 확인 결과와 선택 |
| --- | --- |
| `better-auth` | `1.7.25`로 고정. 1.7.7의 critical Magic Link 및 OAuth Proxy 수정과 이후 1.7.x 수정 포함 |
| `@better-auth/core`, `@better-auth/drizzle-adapter` | Better Auth `1.7.25`가 선택한 호환 버전 사용. 별도 직접 의존성 추가 불필요 |
| `drizzle-orm` | 선언 `^0.45.4`, lockfile `0.45.4`. Better Auth 1.7.25 인증 peer `^0.45.2` 충족 |
| `drizzle-kit` | 선언 `^0.31.11`, lockfile `0.31.11`. 인증 peer `>=0.31.4` 충족 |
| Next.js, React, mysql2 | 현재 16, 19, 3 버전 계열이 인증 peer 범위를 충족 |
| 전이 의존성 | Better Auth의 jose 등은 허용된 패키지 설치에 수반된다. 별도 Cloudflare Access나 직접 jose 인증 구현은 하지 않음 |

공식 [Drizzle adapter](https://better-auth.com/docs/adapters/drizzle)는 MySQL provider와 schema 매핑을 지원한다.
`better-auth/adapters/drizzle`에서 가져온 `drizzleAdapter`에 기존 DB와 `provider: "mysql"`을 전달한다.

adapter의 `transaction: true`를 명시하고 동일 연결의 MySQL 트랜잭션 지원을 실제 DB 테스트로 증명한다.
`@better-auth/drizzle-adapter@1.7.25`의 `dist/index.d.mts`에서 이 옵션의 기본값이 false임을 확인했다.

타입 확인은 `@better-auth/core@1.7.25`의 `dist/types/init-options.d.mts`를 사용했다.
실행 경로는 `better-auth@1.7.25`의 다음 파일에서 확인했다.

| 파일 | 검증한 동작 |
| --- | --- |
| `dist/db/internal-adapter.mjs` | user 생성 전에 validateUserInfo 실행 |
| `dist/oauth2/link-account.mjs` | 연결 전 검사와 기존 OAuth sign-in의 fresh profile 검사 |
| `dist/api/routes/callback.mjs` | 명시적 연결 callback에서도 link-account 검사 |
| `dist/utils/validate-user-info.mjs` | error 객체와 예외를 거절로 처리 |

다시 확인할 때는 다음 명령을 쓴다.

```bash
pnpm view better-auth@1.7.25 peerDependencies dependencies --json
pnpm view @better-auth/drizzle-adapter@1.7.25 peerDependencies --json
```

## 결정

| ID | 결정 | 답 | 누가 | 근거 |
| --- | --- | --- | --- | --- |
| DECISION1 | OAuth와 세션을 직접 구현할까 | 구현하지 않고 Better Auth를 쓴다 | 작성자 | 직접 구현하면 state, 쿠키, 철회를 직접 유지해야 한다. [ADR-037](../../adr/037-private-study-domain.md) |
| DECISION2 | Auth.js를 함께 쓸까 | 쓰지 않는다 | 작성자 | 이미 채택한 Better Auth와 역할이 겹친다 |
