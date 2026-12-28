# FOS Study Blog

GitHub 저장소의 마크다운 파일을 자동으로 동기화하여 렌더링하는 개발자 블로그입니다.

🌐 **Live:** https://blog.fosworld.co.kr

## 주요 기능

- **GitHub 자동 동기화** — `jon890/fos-study` 저장소의 마크다운 파일을 MySQL에 캐싱
- **마크다운 렌더링** — GFM, 코드 하이라이팅(shiki dual theme), Mermaid 다이어그램
- **카테고리/폴더 탐색** — GitHub 디렉토리 구조 기반 자동 분류
- **전문 검색** — MySQL FULLTEXT 인덱스 기반 포스트 검색
- **댓글 시스템** — 포스트별 댓글 (MySQL 저장)
- **방문자 통계** — 포스트 조회수 추적
- **다크/라이트 모드**
- **구조화 로깅**: pino JSON과 개발 환경의 pino-pretty

## 기술 스택

| 구분          | 기술                                           |
| ------------- | ---------------------------------------------- |
| 프레임워크    | Next.js 16 (App Router + Turbopack)            |
| 언어          | TypeScript (strict)                            |
| 스타일링      | Tailwind CSS v4                                |
| 데이터베이스  | MySQL 8.4 + Drizzle ORM                        |
| GitHub 연동   | @octokit/rest                                  |
| 마크다운      | `unified` 기반 변환<br>GFM·KaTeX·Mermaid·Shiki |
| 로깅          | pino                                           |
| 패키지 매니저 | pnpm                                           |

## 시작하기

### 1. 의존성 설치

```bash
pnpm install
```

### 2. 환경 변수 설정

```bash
cp .env.example .env
```

`.env` 에 채울 항목:

```env
GITHUB_TOKEN=ghp_...               # GitHub PAT (API rate limit 대응). 파일로 줄 때는 GITHUB_TOKEN_FILE
DATABASE_URL=mysql://fos_user:fos_password@localhost:13307/fos_blog
SYNC_API_KEY=your_random_key       # /api/sync 엔드포인트 보호용
NEXT_PUBLIC_SITE_URL=http://localhost:3000  # 비우면 운영 주소를 쓴다
```

나머지는 비워도 됩니다. 전체 목록은 `.env.example`, 기본값은 `src/env.ts` 에 있습니다.

### 3. 데이터베이스 시작 및 스키마 적용

```bash
docker compose -f local/docker-compose.yml up -d
pnpm exec tsx --env-file=.env scripts/migrate.ts
```

`pnpm db:migrate:runtime` 도 같은 스크립트지만 `.env` 를 읽지 않습니다. `DATABASE_URL` 을 환경 변수로 준 곳에서만 씁니다.

### 4. 개발 서버 실행

```bash
pnpm dev
```

http://localhost:3000에서 확인할 수 있습니다.

### 5. 콘텐츠 동기화

로컬에서는 직접 부릅니다. 운영에서는 [글 저장소의 push 가 부릅니다](#배포와-글-반영).

```bash
curl -X POST http://localhost:3000/api/sync \
  -H "Authorization: Bearer <SYNC_API_KEY>"
```

## 유용한 명령어

```bash
pnpm dev           # 개발 서버
pnpm build         # 프로덕션 빌드
pnpm lint          # 코드 규칙 검사 (oxlint)
pnpm format        # 포맷 적용 (oxfmt)
pnpm format:check  # 포맷 검사
pnpm type-check    # TypeScript 검사
pnpm test          # 테스트 (Vitest)

docker compose -f local/docker-compose.yml up -d
docker compose -f local/docker-compose.yml down
pnpm db:studio     # Drizzle Studio GUI
pnpm db:generate   # 마이그레이션 파일 생성
pnpm exec tsx --env-file=.env scripts/migrate.ts # 마이그레이션 적용
```

실DB 테스트는 loopback의 `fos_blog_test_` 접두사 DB를 `TEST_DATABASE_URL`로 지정해 실행한다.
일반 `DATABASE_URL`을 테스트 DB로 대신 사용하지 않는다.

```bash
RUN_DB_TESTS=1 pnpm test --fileParallelism=false
```

## 프로젝트 구조

```
fos-blog/
├── src/
│   ├── app/              # Next.js 페이지 + API 라우트
│   ├── components/       # 재사용 UI 컴포넌트
│   ├── services/         # 비즈니스 로직 (동기화, 포스트 조회)
│   ├── infra/
│   │   ├── db/           # Drizzle 스키마 + 레포지토리
│   │   └── github/       # GitHub API 클라이언트
│   ├── lib/              # 공유 유틸 (markdown, logger)
│   ├── middleware/       # rate limit (rateLimit.ts), 서버 액션 검사 (serverAction.ts)
│   └── proxy.ts          # 미들웨어 thin orchestrator
├── local/                # Docker Compose + MySQL 초기화
├── drizzle/              # 마이그레이션 파일 (자동 생성)
├── docs/                 # 구조, 흐름, 기능 설계, 결정 기록
└── Dockerfile            # 홈서버 배포용
```

## 배포와 글 반영

홈서버의 Docker 컨테이너로 운영합니다. 앱과 글 모두 `main` 에 push 하면 자동으로 반영됩니다.

| 바꾼 것 | 반영되는 과정 |
| --- | --- |
| 앱(이 저장소) | [게시 워크플로](.github/workflows/deploy.yml)가 이미지를 GHCR 에 올리고, 게시 웹훅이 홈서버의 배포 작업을 부릅니다. 놓친 게시는 홈서버가 주기적으로 찾아 배포합니다. |
| 글(`jon890/fos-study`) | push 웹훅이 홈서버의 동기화 작업을 부르고, 그 작업이 `/api/sync` 를 부릅니다. |

- 컨테이너는 시작할 때 데이터베이스 마이그레이션을 먼저 적용합니다.
- 글의 웹훅을 놓쳐도 다음 push 나 수동 동기화가 그동안의 변경을 함께 반영합니다. 순서와 실패 처리는 [콘텐츠 동기화 설계](docs/features/content-sync/design.md)에 있습니다.

## 라이선스

MIT License
