# 최신 글 목록 페이지

**Route:** `/posts/latest`
**진입점:** [최신 글 페이지](../../src/app/(blog)/posts/latest/page.tsx)
**갱신일:** 2026-09-07

## 목적과 조회

활성 글을 업데이트 순으로 계속 탐색한다.
홈의 최근 글 영역에서 진입하고 카드를 선택하면 글 상세로 이동한다.

- 첫 10개는 서버에서 렌더링하고 이후 10개씩 추가 조회한다.
- 정렬은 `updated_at DESC, id DESC`이며 복합 cursor를 사용한다.
- 추가 조회는 `/api/posts/latest`에서 수행한다.
- 카드에는 조회수를 함께 표시하고 썸네일 중심의 grid 변형을 사용한다.

정렬 방식을 선택한 이유는 [ADR-002](../adr/002-pagination.md)에 있다.

## 공통 목록 동작

로딩, 재시도, 종료 안내와 접근성은 [공통 글 목록 동작](../features/post-list-browsing/design.md#글-목록의-공통-동작)을 따른다.
최초 조회가 실패하면 빈 목록으로 렌더링하지 않는다. 처리 기준은 [캐시와 갱신](../development-rules.md#캐시와-갱신)을 따른다.

카드·대표 이미지 규칙은 [글 카드 설계](../features/post-cards/design.md#대표-이미지-선택),
목록 상태 처리는 [PostsInfiniteList](../../src/components/PostsInfiniteList.tsx)가 담당한다.

## 색인과 갱신

`robots: { index: false, follow: true }`로 목록 자체의 색인을 제외한다.
`revalidate = 60`을 사용하고 별도 정적 경로 목록은 생성하지 않는다.
색인 정책의 이유는 [색인 제외](../features/post-list-browsing/design.md#색인-제외)에 있다.
