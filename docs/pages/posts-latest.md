# 모든 글 페이지

**Route:** `/posts/latest`
**진입점:** [최신 글 페이지](../../src/app/(blog)/posts/latest/page.tsx)

## 목적과 배치

활성 글 전체를 쓴 날짜의 역순으로, 달마다 나눠 한 화면에 보인다. [목록에서 빼는 글](../features/post-list-browsing/design.md#목록에서-빼는-글)은 넣지 않는다.
최근에 쓴 글은 제목 뒤에 [새 글 배지](../design.md#새-글-배지)를 붙인다.
옆 단(좁은 화면은 목록 위)에서 주제를 고르면 그 [주제 화면](./category-detail.md)으로 이동한다.

목록, 주제 고르기, 낱말로 찾기는 주제 화면과 같은 조각을 쓴다.
동작은 [달별 글 목록](../features/post-list-browsing/design.md#달별-글-목록)에 있다.

최초 조회가 실패하면 빈 목록으로 렌더링하지 않는다. 처리 기준은 [캐시와 갱신](../development-rules.md#캐시와-갱신)을 따른다.

## 색인과 갱신

`robots: { index: false, follow: true }`로 목록 자체의 색인을 제외한다.
canonical은 자기 주소다. 적지 않으면 레이아웃의 값인 홈을 가리킨다.
`revalidate = 60`을 사용하고 별도 정적 경로 목록은 생성하지 않는다.
색인 정책의 이유는 [색인 제외](../features/post-list-browsing/design.md#색인-제외)에 있다.
