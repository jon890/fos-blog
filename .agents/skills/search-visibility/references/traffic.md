# 유입을 읽는 방법

웹 화면은 `/fos-skills:browser` 로 연다. 프로필 용도는 `personal` 이다. 로그인 화면이 나오면 사용자를 부른다.
읽은 숫자에는 언제나 기간을 붙인다.

## 구글 Search Console

속성 이름은 `sc-domain:blog.fosworld.co.kr` 이다. 루트 도메인이나 `https://` 로 시작하는 속성은 접근 권한이 없다고 나온다.
아래 주소의 `R` 자리에 `resource_id=sc-domain%3Ablog.fosworld.co.kr` 을 넣는다.

| 볼 것 | 주소 | 적을 값 |
| --- | --- | --- |
| 노출과 클릭 | `https://search.google.com/search-console/performance/search-analytics?R&num_of_days=28` | 노출, 클릭, 평균 순위, 많이 나온 검색어. 석 달은 `num_of_months=3` |
| 글마다의 노출 | 위 주소에 `&breakdown=page` | 많이 나온 글 |
| 색인 | `https://search.google.com/search-console/index?R` | 색인된 수, 색인되지 않은 이유마다의 수 |
| 사이트맵 | `https://search.google.com/search-console/sitemaps?R` | 마지막으로 읽은 날짜와 발견한 수 |
| 직접 조치 | `https://search.google.com/search-console/manual-actions?R` | 문제가 있는지 |

- **색인하지 않은 이유 가운데 "크롤링됨 - 현재 색인이 생성되지 않음" 을 먼저 본다.** 구글이 읽고도 넣지 않은 글이라 기술 문제가 아니라 내용이나 신뢰의 문제다. 줄을 누르면 글 목록이 나온다.
- **사이트맵의 마지막으로 읽은 날짜가 한 달보다 오래됐으면** 5단계에서 다시 제출한다.

### 사이트맵 다시 제출

사이트맵 화면의 입력칸에 `https://blog.fosworld.co.kr/sitemap.xml` 을 넣고 `제출` 을 누른다.
목록의 제출 날짜가 오늘로 바뀌고 상태가 `성공` 인지 본다.

## 네이버 서치어드바이저

시작 주소는 `https://searchadvisor.naver.com/console/board` 다.
사이트를 등록하고 HTML 태그로 소유를 확인한 뒤, `요청` 의 `사이트맵 제출` 과 `RSS 제출` 을 한다.

## 실제 방문

운영 저장소의 유입 집계 명령을 쓴다. 이름과 실행법은 그 저장소의 `services/blog/README.md` 가 갖는다.

- **2026-12-26 낮 이전과 이후의 방문 수를 비교하지 않는다.** 그때부터 브라우저로 실제로 연 화면만 센다. 그 전의 값에는 봇이 섞여 있다.
- 방문 기록에는 어디서 왔는지가 없다. 검색에서 온 수는 Search Console 의 클릭으로 본다.
- 검색 봇이 막히는지는 집계 명령의 봇 응답 코드로 본다. 4xx 와 5xx 가 섞여 있으면 막는 쪽을 찾는다.
