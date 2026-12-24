# ADR Index: 기술 결정 기록

이 문서는 **코드/설정/git log로 자명하지 않은 기술 결정**만 기록한다.
자명한 사항(파일 위치, 함수명, 단순 구현 선택)은 제외.
AI 에이전트가 설계 철학을 빠르게 추론하기 위한 컨텍스트.

**운영 규칙**: ADR 1개는 파일 1개(`docs/adr/NNN-slug.md`)와 이 INDEX 의 링크 한 줄로 이뤄진다.
새 ADR 은 `docs/adr/NNN-slug.md` 를 만들고 아래 적절한 분류에 링크를 추가한다.
결번(012 등)은 재사용하지 않는다(결번 보존).

---

## 콘텐츠 & UX

- [ADR-001](./001-infinite-scroll-page.md) — 무한 스크롤 페이지 (SSR 첫 페이지와 클라이언트 fetch 하이브리드)
- [ADR-003](./003-home-entry-ux.md) — 홈 진입 UX (섹션 하단 CTA 버튼, 카테고리 링크와 차별화)
- [ADR-005](./005-list-page-noindex.md) — 리스트 페이지 `noindex` (`/posts/latest|popular`)
- [ADR-010](./010-strip-leading-h1.md) — Markdown 본문 선두 H1 제거 (`stripLeadingH1`)
- [ADR-022](./022-about-page.md) — About 페이지 co-located CSS 와 2단계 avatar
- [ADR-024](./024-rss-feed.md) — RSS feed (RSS 2.0, pubDate=createdAt)

## 데이터 & API

- [ADR-002](./002-pagination.md) — 페이지네이션 (최신=cursor, 인기=offset+pagePath)
- [ADR-004](./004-infinite-scroll-api-route.md) — 무한 스크롤 데이터 fetch = API Route
- [ADR-023](./023-tag-system.md) — 태그 시스템 (posts.tags JSON, JSON_CONTAINS)
- [ADR-025](./025-series-system.md) — 시리즈 메타데이터, 순서 정책, 목록 경로
- [ADR-030](./030-multi-category.md) — 경로 주 카테고리와 frontmatter 추가 카테고리를 함께 사용

## OG 이미지 & 공유

- [ADR-007](./007-og-image-hybrid.md) — 동적 OG와 정적 대체 이미지의 기본 정책. ADR-033이 글 전용 썸네일 우선을 확장
- [ADR-008](./008-og-font-pretendard.md) — Pretendard subset WOFF 로컬 번들 (UI/OG 통일)
- [ADR-009](./009-og-nodejs-runtime.md) — `ImageResponse` 런타임 = Node.js
- [ADR-011](./011-og-catchall-api-route.md) — catch-all OG 이미지 = API Route 우회
- [ADR-033](./033-post-thumbnail-fallback.md) — ADR-007을 확장하는 글 전용 썸네일 우선과 카테고리별 생성 이미지

## 도메인 & SEO 검색 노출

- [ADR-013](./013-main-domain.md) — 메인 도메인 단일화 (`blog.fosworld.co.kr`, `/ads.txt` 만 예외)
- [ADR-014](./014-adsense-approval.md) — AdSense 승인 요건 (privacy/about/contact, GitHub 프로필 fetch)
- [ADR-035](./035-category-url-canonical.md) — 카테고리 URL 소문자 정규화와 canonical 고정 (plan059)
- [ADR-036](./036-thin-category-noindex.md) — 내용이 얇은 카테고리 페이지를 색인에서 제외 (plan060)
- [ADR-039](./039-missing-vs-lookup-failure-indexing.md) — 없는 대상만 색인에서 제외하고 조회 실패에는 색인 여부를 단언하지 않음

## 보안 & 안정성

- [ADR-015](./015-visit-tracking.md) — Visit tracking 경로 유효성과 middleware 분리
- [ADR-016](./016-rate-limiting.md) — 메모리 기반 요청 제한과 IP·UA 우회 조건의 운영 전제
- [ADR-018](./018-db-migration-auto.md) — DB 마이그레이션 자동화 (컨테이너 부팅 시 drizzle migrator 실행)

## 디자인 시스템

- [ADR-040](./040-hall-design.md) — 코발트 단색, 명조 제목, 각진 모양과 직접 보내는 글꼴
- [ADR-017](./017-design-system.md) — [ADR-040](./040-hall-design.md)이 대체. 절제된 개발 도구형 디자인, npm 글꼴
- [ADR-029](./029-design-md.md) — `DESIGN.md`를 도입하고 실제 토큰은 `globals.css`에서 관리

## 마크다운 / 콘텐츠 렌더

- [ADR-019](./019-code-highlight.md) — 코드 블록 하이라이팅 (rehype-pretty-code, shiki dual theme)
- [ADR-020](./020-markdown-unified-async.md) — 마크다운 변환 react-markdown → unified async (server component, plan014)
- [ADR-021](./021-comment-design.md) — 댓글 폼, 오류 code 매핑, 번들 분리와 저장 이스케이프의 표시 한계
- [ADR-026](./026-markdown-sanitize.md) — 원시 HTML을 HAST 단계에서 정제하고 필요한 속성만 허용
- [ADR-027](./027-katex.md) — KaTeX 수식 렌더링 도입 (remark-math, rehype-katex output:"html", plan044)
- [ADR-032](./032-glossary-sync-and-mentions.md) — 콘텐츠 용어집 동기화, 언급 페이지 사전 계산, sanitize 이후 요청별 HAST 변환 (plan054)
- [ADR-034](./034-description-extraction.md) — 글 요약은 산문 블록만 모으고 링크가 있는 첫머리 인용문과 이동 링크 줄은 제외 (plan058)

## 컴포넌트 분리

- [ADR-028](./028-series-card.md) — 시리즈 인덱스 카드는 PostCard variant 가 아닌 별도 SeriesCard 컴포넌트 (plan047)

## 메타 / 문서 구조

- [ADR-031](./031-adr-file-split.md) — ADR별 파일 분리와 공유 인덱스에 남는 병합 비용

## 개인 학습자료

- [ADR-037](./037-private-study-domain.md): 공개 글과 개인 자료를 분리하고 관리자와 수집기 권한을 구분한다.
- [ADR-038](./038-study-atomic-ingestion.md): 수집 cursor와 자료, 재시도 영수증을 원자적으로 저장한다.
