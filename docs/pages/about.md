# 소개 페이지

**Route:** `/about`
**진입점:** [About 페이지](../../src/app/(blog)/about/page.tsx)

## 목적과 구성

작성자 프로필, 사이트 통계, 기술 스택과 외부 링크를 제공한다.
이 페이지를 두는 배경은 [개인정보처리방침 페이지](./privacy.md#목적)에 있다.

프로필 이미지는 두 층으로 구성한다.
이니셜을 항상 그리고 GitHub 이미지 주소가 있으면 그 위에 사진을 덮는다.
GitHub 조회가 실패하거나 요청 한도에 걸려도 이니셜이 남아 카드의 모양이 깨지지 않는다.

스타일은 [About CSS](../../src/app/(blog)/about/about.css)가 소유하며, Tailwind 대신 CSS 파일을 쓰는 이유는 그 파일의 머리 주석에 있다.

## 데이터와 실패 처리

| 조회 | 정상 동작 | 실패 처리 |
| --- | --- | --- |
| GitHub 프로필 | Bearer 인증으로 공개 프로필 요청, fetch `revalidate = 3600` | 401·403이면 무인증으로 즉시 재요청하며 그 fetch는 `revalidate = 60`. 최종 실패나 예외는 대체 프로필 표시 |
| 사이트 통계 | 활성 글 수, 주 카테고리 수, 활성 글의 가장 최근 수정 시각 조회 | 0으로 대체하지 않는다. 처리 기준은 [캐시와 갱신](../development-rules.md#캐시와-갱신)을 따른다 |
| 기술 스택·외부 링크 | 페이지의 정적 정의 | 외부 조회 없음 |

재요청의 60초는 캐시 갱신 설정이며 재시도 전 대기 시간이 아니다.
프로필은 코드에 적거나 빌드할 때 받지 않고 실행 중에 조회한다.
프로필을 바꿀 때마다 다시 배포하지 않고, GitHub 조회 실패가 빌드를 막지 않게 하려는 것이다.
프로필 정책은 [GitHubProfileService](../../src/services/GitHubProfileService.ts),
통계 계산은 [StatsService](../../src/services/StatsService.ts)가 담당한다.

## 갱신

페이지의 `revalidate = 3600`을 사용한다.
