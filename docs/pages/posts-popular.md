# 인기 글 목록 페이지

**Route:** `/posts/popular`
**진입점:** [인기 글 페이지](../../src/app/(blog)/posts/popular/page.tsx)

## 목적과 조회

방문 기록이 있는 활성 글을 조회수 순으로 계속 탐색한다.
홈의 "많이 읽은 글"에서 들어온다. 글마다 순위, 제목, 요약, 그림, 조회수를 한 행에 보인다.

- 첫 10개 경로를 서버에서 조회하고 이후 10개씩 추가 조회한다.
- 정렬은 `visit_count DESC, page_path ASC`이며 offset을 사용한다.
- 방문 기록이 없는 글은 목록에서 제외한다.
- 경로에 대응하는 활성 글이 없으면 그 행을 생략하므로 표시 수는 조회한 경로 수보다 적을 수 있다.
- 방문 기록에는 처음 열린 주소의 대소문자가 남는다. 글과 대소문자만 다른 기록은 그 글의 조회수로 보고 글의 경로로 보인다.
- 추가 조회는 `/api/posts/popular`에서 수행한다.

동점의 순서를 유지하는 이유와 offset 선택은 [ADR-002](../adr/002-pagination.md)에 있다.
로딩, 재시도, 종료 안내와 접근성은 [인기 글의 이어 보기](../features/post-list-browsing/design.md#인기-글의-이어-보기)를 따른다.

최초 조회가 실패하면 빈 목록으로 렌더링하지 않는다. 처리 기준은 [캐시와 갱신](../development-rules.md#캐시와-갱신)을 따른다.

## 색인과 갱신

`robots: { index: false, follow: true }`로 목록 자체의 색인을 제외한다.
조회수 변동에 맞춰 `revalidate = 600`으로 갱신하고 별도 정적 경로 목록은 생성하지 않는다.
색인 정책의 이유는 [색인 제외](../features/post-list-browsing/design.md#색인-제외)에 있다.
