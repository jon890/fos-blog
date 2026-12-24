# /series — 시리즈 인덱스 페이지

## 목적

블로그에 등록된 모든 시리즈를 한 곳에서 발견할 수 있는 진입점. plan033 의 시리즈 시스템에서 의도적으로 OOS 였던 부분을 plan047 에서 채움.

## 진입점

- 전역 (모든 페이지): Header `navLinks`의 "03 / 시리즈"
- 홈: "인기 글"과 "최근 글" 사이 "시리즈" 섹션(최근 업데이트 4개)의 "시리즈 더 보기"

카드를 선택하면 `/series/<name>`으로 이동하고, 그 안의 글 카드에서 글 상세로 이어진다.
글 상세는 `ArticleHero`와 `ArticleFooter`의 시리즈 링크로 `/series/<name>`에 바로 들어간다.

## 컴포넌트 구성

| 컴포넌트 | 역할 |
|---|---|
| `PostsListSubHero` | eyebrow="SERIES", title="시리즈", meta=`${total} SERIES` 헤더 |
| `SeriesCard` (plan047) | 시리즈 카드 — 카테고리 chip · "N posts" · 시리즈명 · 첫 글 description · latestUpdatedAt |

## 데이터 흐름

`post.getAllSeries()` 단일 호출. `SeriesInfo[]` 를 `latestUpdatedAt DESC` 정렬 상태로 반환받아 `SeriesCard` grid 에 매핑.

시리즈 0건이면 `notFound()` 대신 빈 상태 메시지 ("아직 등록된 시리즈가 없습니다") — 시리즈는 선택적 메타라 부재가 자연스러움.

## revalidate

`export const revalidate = 300` (ISR 5분). 새 글 sync 후 시리즈 인덱스 반영 지연을 태그 페이지와 동일하게 맞춤.

## Notes

- 정렬: `latestUpdatedAt DESC` — "활발한 시리즈가 위" (plan047 결정)
- 카드 시각 언어: `PostCard` grid variant 와 의도적 일치 — border / hover / 카테고리 chip / typography 토큰 동일
- `PostCard`의 variant로 만들지 않은 이유: 시리즈는 글 모음이라 필드의 뜻이 다르다. 시리즈의 글 수, 마지막 갱신일, 첫 글의 분류와 설명을 글 카드의 작성일, 조회수와 한 컴포넌트에 담으면 props 타입과 분기가 함께 늘어난다
- pagination 미구현 — 시리즈 수는 글 수보다 훨씬 적어 limit 없이 전체 fetch
- URL 인코딩: `/series` 자체는 정적. 카드 클릭 시 `/series/<encodeURIComponent(name)>` 로 이동
- 조회가 실패하면 빈 상태 메시지로 바꾸지 않는다. 처리 기준은 [캐시와 갱신](../development-rules.md#캐시와-갱신)을 따른다
