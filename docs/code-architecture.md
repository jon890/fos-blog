# 코드 구조

새 파일을 어디에 두고 무엇을 import할 수 있는지 적는다.
fos-blog는 GitHub의 마크다운을 MySQL로 동기화해 Next.js App Router로 보여주며, Docker 컨테이너에서 Next.js standalone 출력으로 실행한다.

코드 작성, 로깅, 캐시 규칙은 [개발 규칙](./development-rules.md), 실행 순서는 [주요 흐름](./flow.md)에 있다.
기능 하나의 책임과 동작은 `docs/features/` 아래의 설계 문서가 소유한다.

## 디렉터리 배치

| 폴더 | 넣는 것 | 넣지 않는 것 |
| --- | --- | --- |
| `src/app/` | 라우팅, 메타데이터, 화면 조합, Route Handler, 공유 이미지 | 여러 Repository를 조합하거나 외부 시스템을 바꾸는 흐름 |
| `src/app/(blog)/` | 공개 페이지와 공개 레이아웃, 광고 | 관리자 화면 |
| `src/app/admin/` | 로그인, 장애 안내, `(protected)/` 아래의 관리자 화면 | 공개 장식, 광고, 방문 통계 |
| `src/app/api/` | HTTP 입력 검증, 인증, 응답 변환 | 도메인 흐름과 트랜잭션 |
| `src/components/` | 다시 쓰는 UI와 클라이언트 상호작용 | DB 연결, Repository 생성, 서버 로거 |
| `src/components/ui/` | 여러 화면이 쓰는 공통 조각. 목록은 [디자인 문서](./design.md#4-공통-조각)에 있다 | 한 화면에서만 쓰는 모양 |
| `src/services/` | 동기화, 용어집, RSS, 통계, 학습자료 같은 도메인 흐름 | HTTP 형식, 화면 |
| `src/infra/db/` | DB 연결, 스키마, Repository | 화면과 HTTP 규칙 |
| `src/infra/github/` | GitHub API 호출과 콘텐츠 파일 처리 | 글 저장 순서 결정 |
| `src/lib/` | 마크다운 전처리, 경로, 날짜, 로깅, 인증 판정 같은 공용 기능 | 화면 조합 |
| `src/middleware/` | 요청 제한, 서버 액션 검사, 방문 기록의 구현 | API 인증 |
| `scripts/` | 마이그레이션과 빌드 보조처럼 따로 실행하는 작업 | 앱이 import하는 코드 |
| `drizzle/` | 생성한 마이그레이션과 metadata | 직접 고친 생성 SQL |

`src/proxy.ts`는 `src/middleware/`의 처리를 순서대로 조합하는 Next.js 진입점이다.

## 새 파일을 둘 자리

1. 한 화면에서만 쓰는 스타일과 테스트는 그 화면의 폴더에 둔다.
2. 다시 쓰는 UI는 `src/components/`에 둔다. 두 화면 이상이 쓰는 모양은 `ui/`에 둔다. 기능별 폴더가 있으면 그 안에 둔다.
3. 여러 Repository를 조합하거나 외부 시스템을 바꾸는 흐름은 `src/services/`에 둔다.
4. SQL과 트랜잭션은 `src/infra/db/repositories/`, 테이블 정의는 `src/infra/db/schema/`에 둔다.
5. 브라우저와 서버가 함께 쓰는 타입과 검증은 `src/lib/`에 둔다.
   주제 정보는 `category-meta.ts`, 사이트 문구는 `site.ts`가 원본이다.
6. 새 추상화나 의존성을 더하기 전에 기존 Repository, 서비스, 유틸리티를 먼저 확인한다.

새 공개 페이지는 `src/app/(blog)/`에 두고 `docs/pages/`의 문서를 함께 만든다.
새 관리자 페이지는 `src/app/admin/(protected)/`에 두고 해당 기능 문서를 고친다.
라우트와 문서의 대응은 [문서 점검 절차](../.claude/docs-audit-overlay.md#페이지-문서)의 표가 원본이다.

## 의존 방향

```text
app
  ↓
services
  ↓
infra/db · infra/github

lib: 위의 모든 계층이 쓰는 공용 기능
```

- `src/app/`은 `src/services/`와 `src/components/`를 부른다. 반대로 부르지 않는다.
- `src/services/`는 `src/infra/`를 부른다. 반대로 부르지 않는다.
- `src/components/`는 DB 연결이나 Repository 인스턴스를 만들지 않는다. 표시용 타입과 상수는 import할 수 있다.
- 클라이언트 컴포넌트는 서버 로거와 DB 연결을 import하지 않는다.
- 서버 런타임에 의존하는 마크다운 모듈은 `server-only`를 선언한다. 기준은 [마크다운 렌더링](./features/markdown-rendering/design.md#책임과-경계)에 있다.

`src/lib/`에는 순수 계산만 있는 것이 아니다.
관리자 인증 판정과 동기화 진입 함수는 `src/lib/`에서 DB나 서비스를 부른다. 이런 모듈은 클라이언트 컴포넌트에서 import하지 않는다.

### 직접 조회와 서비스 위임

단순 조회 페이지와 Route Handler는 `getRepositories()`를 직접 부를 수 있다.
홈, 카테고리, 글과 태그와 시리즈 목록, 댓글, 검색, 방문 API가 이 방식을 쓴다.

여러 Repository를 조합하거나 외부 부수 효과를 다루는 도메인 흐름은 서비스에 둔다.
판정 기준은 [프로젝트 지침](../AGENTS.md#아키텍처-경계)을 따른다.

`getRepositories()`는 React `cache()`로 한 요청 안에서 Repository 인스턴스를 재사용한다.
서비스와 단순 조회 진입점에서 Repository를 구성할 때 사용한다.

## 이름 규칙

| 대상 | 규칙 |
| --- | --- |
| 컴포넌트 | PascalCase 이름과 파일명, 이름 있는 export |
| Repository, Service | 파일명과 클래스 이름을 같게 하고 `Repository`, `Service`로 끝낸다 |
| 테스트 | 대상 코드 옆의 `*.test.ts` 또는 `*.test.tsx` |
| import 경로 | `@/*` 별칭으로 `src/` 아래를 가리킨다 |

다음 파일과 폴더는 정해진 자리에서 옮기지 않는다.

- `src/app/categories/opengraph-image.tsx`: `(blog)` route group 안으로 옮기면 Next.js가 공개 URL에 해시를 붙인다.
- `src/app/not-found.tsx`, `src/app/opengraph-image.tsx`: 루트와 공개 화면이 함께 쓰므로 원래 자리에 둔다.
- `src/app/og-default.png/`, `src/app/api/og/thumbnails/`: 이미 공유된 예전 이미지 주소를 새 공유 이미지로 보낸다. 지우면 그 주소가 404가 된다.
- sitemap, robots, RSS, 아이콘과 `src/app/api/`: 경로가 공개 URL을 정하므로 임의로 옮기지 않는다.
- `src/app/admin/login/`: `(protected)` 안에 두면 로그인하지 않은 사용자의 리디렉션이 반복된다.

<!-- 문서 양식: code-architecture -->
