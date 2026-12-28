# 태그 글 목록 페이지

**Route:** `/tag/[name]`
**진입점:** [태그 페이지](../../src/app/(blog)/tag/[name]/page.tsx)

## 목적과 배치

선택한 태그가 달린 활성 글을 모두 달별로 나눠 한 줄씩 보인다. 최근에 쓴 글이 먼저다.
[목록에서 빼는 글](../features/post-list-browsing/design.md#목록에서-빼는-글)은 넣지 않고 글 수에도 세지 않는다.
최근에 쓴 글은 제목 뒤에 [새 글 배지](../design.md#새-글-배지)를 붙인다.
글이 없는 태그는 404로 응답한다.
일반 조회 실패를 빈 태그로 바꾸지는 않는다.

페이지네이션과 전체 태그 인덱스 `/tags`는 제공하지 않는다.
범위의 이유는 [ADR-023](../adr/023-tag-system.md)을 따른다.

## 메타데이터와 갱신

태그는 저장할 때 소문자로 바꾸므로 대표 주소도 소문자다.
`/tag/Java`와 `/tag/java`는 같은 글을 보이고, canonical은 둘 다 `/tag/java`를 가리킨다. 글 화면의 태그 링크도 소문자 주소를 쓴다.

| 태그의 글 수 | robots 처리 |
| --- | --- |
| 0편 | `index: false, follow: false`. canonical도 내지 않음 |
| 색인 기준보다 적음 | `index: false, follow: true` |
| 색인 기준 이상 | 페이지에서 별도 robots를 명시하지 않음 |
| 조회 실패 | robots를 명시하지 않음. 일시 장애를 태그 부재로 단정하지 않는다 |

색인 기준은 카테고리의 직속 글 기준과 같은 상수([category-index-policy.ts](../../src/lib/category-index-policy.ts))를 쓴다.
태그 화면에는 글 목록만 있어, 목록만으로 카테고리를 색인할 때와 같은 이유가 적용된다. 이유는 [얇은 카테고리](./category-detail.md#얇은-카테고리)에 있다.

`revalidate = 300`을 사용한다.
`generateStaticParams`는 빈 목록을 반환하며, 처음 요청할 때 렌더링하고 결과를 캐시한다.
이 선언을 빼면 요청마다 스트리밍해 없는 태그도 200으로 응답한다.
