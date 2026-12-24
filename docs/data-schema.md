# 저장 형식

저장 형식을 정의한 코드로 가는 목차와 형식을 바꿀 때 지킬 규칙을 적는다.
필드의 뜻, 제약, 인덱스의 이유는 정의 파일의 주석에 있다.

## 관리 원칙

스키마 단일 소스는 `src/infra/db/schema/`다. 생성한 마이그레이션은 `drizzle/`에 둔다.

- 글은 GitHub 파일 경로로 식별한다. slug나 제목으로 같은 글인지 판단하지 않는다.
- 사용자에게 보이는 글 조회는 활성 글로 제한한다.
- 인증 테이블도 Drizzle 마이그레이션으로 만든다. Better Auth의 직접 DB migrate는 사용하지 않는다.
- 학습자료 테이블은 공개 글, 인증 테이블과 FK로 연결하지 않는다.

### 스키마 변경과 마이그레이션

DB 스키마를 바꿀 때는 다음 순서를 따른다.

1. 스키마 소스를 수정하고 `pnpm db:generate`로 `drizzle/` 산출물을 생성한다.
2. 생성 SQL과 metadata를 직접 편집하지 않고, 데이터 삭제와 파괴적 변경 여부를 검토한다.
3. 스키마와 생성된 마이그레이션을 같은 커밋에 포함한다.
4. 격리된 로컬 MySQL에서 운영과 같은 실행기인 `pnpm db:migrate:runtime`으로 적용을 검증한다.

운영 DB에 `pnpm db:push`를 사용하지 않는다.
이 명령은 버려도 되는 로컬 실험에만 허용하며, 커밋 전에 마이그레이션으로 바꾸거나 실험 변경을 되돌린다.

[Dockerfile](../Dockerfile)은 컨테이너 시작 시 `migrate.js`가 성공한 뒤 `server.js`를 실행한다.
문서 승인이나 로컬 검증은 운영 DB 적용과 배포 승인을 대신하지 않는다.

[마이그레이션 실행기](../scripts/migrate.ts)는 DB 연결 재시도와 최종 연결 실패 로그의 DB URL 비밀번호를 가린다.
이를 모든 애플리케이션 로그에 적용되는 자동 마스킹으로 가정하지 않는다.

`posts`를 바꾸는 작업은 검색 인덱스를 다시 만들 수 있다.
마이그레이션 실행기가 아닌 도구로 바꾸거나 덤프를 복원할 때는 먼저 [인덱스를 다시 만들 때](./features/post-search/design.md#인덱스를-다시-만들-때)의 규칙을 확인한다.

### 시각 저장

화면, 정렬, sitemap, RSS에 쓰는 시각은 DB 기본값(`defaultNow()`, `onUpdateNow()`)에 맡기지 않고 앱이 `new Date()`로 넣는다.
Drizzle은 `timestamp`를 UTC 글자로 쓰고 읽지만, DB 기본값은 DB 서버의 시간대로 저장된다.
DB 서버가 한국 시간이면 기본값으로 저장한 시각은 9시간 늦게 읽힌다.

연결의 세션 시간대를 UTC로 바꿔서 해결하지 않는다.
`timestamp`는 세션 시간대로 변환되므로 이미 저장된 글의 날짜가 9시간 당겨진다.
연결 옵션 `timezone: "Z"`는 mysql2가 `Date`를 글자로 바꾸는 방식만 정하고 세션 시간대는 바꾸지 않는다.

이 기준을 적용하기 전에 DB 기본값으로 저장한 댓글은 자동으로 보정되지 않는다.
DB 서버가 UTC가 아니면 그 댓글은 어긋난 시각으로 보이고, 새 댓글과 최신순이 섞일 수 있다.

`sync_logs.synced_at`은 DB 기본값을 유지한다.
최신 기록을 고르는 정렬에만 쓰며, 기준을 바꾸면 새 기록이 기존 기록보다 앞선 시각으로 저장된다.

글의 생성일과 수정일을 정하는 규칙은 [글 날짜](./features/content-sync/design.md#글-날짜)에 있다.

## 저장 형식 목차

| 담는 것 | 정의 |
| --- | --- |
| 동기화한 글의 본문과 메타데이터 | [posts](../src/infra/db/schema/posts.ts) |
| 카테고리의 표시 정보와 글 수(`post_count`) 집계 캐시 | [categories](../src/infra/db/schema/categories.ts) |
| 폴더와 README 본문 | [folders](../src/infra/db/schema/folders.ts) |
| 글의 댓글 | [comments](../src/infra/db/schema/comments.ts) |
| 페이지별 방문 수 집계 | [visit_stats](../src/infra/db/schema/visitStats.ts) |
| 하루 단위 중복 방문을 가리는 기록 | [visit_logs](../src/infra/db/schema/visitLogs.ts) |
| 용어 정의 | [glossary_terms](../src/infra/db/schema/glossaryTerms.ts) |
| 용어가 언급된 글과 README | [glossary_mentions](../src/infra/db/schema/glossaryMentions.ts) |
| 동기화 실행 결과 | [sync_logs](../src/infra/db/schema/syncLogs.ts) |
| 관리자 계정, 세션, 연결된 GitHub 계정, 인증 확인값 | [auth 테이블](../src/infra/db/schema/auth.ts) |
| 학습자료의 소스, 자료, 개인 상태, 추천과 게시 이력, 재시도 영수증 | [study 테이블](../src/infra/db/schema/study.ts) |

여러 테이블에 걸친 저장 규칙은 [학습자료 설계](./features/study-library/design.md#실패와-일관성)와 [관리자 인증 설계](./features/admin-auth/design.md#저장-계약)에 있다.

<!-- 문서 양식: data-schema -->
