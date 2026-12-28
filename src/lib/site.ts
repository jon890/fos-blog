/**
 * 사이트 문구. 화면, 메타데이터, RSS, 공유 이미지가 함께 읽는다.
 * 글 수와 페이지 수처럼 바뀌는 값은 적지 않고 데이터에서 읽는다.
 * 주제의 이름과 설명은 category-meta.ts 에 있다.
 */

export const SITE = {
  name: "FOS Study",
  title: "FOS Study, 백엔드가 돌아가는 이유를 따라가는 기록",
  description:
    "커넥션 풀, 인덱스, 카프카, 쿠버네티스, LLM 서빙까지. 백엔드 개발자가 일하며 부딪힌 문제와 공부한 내용을 원인부터 따라가며 적습니다.",
  footer: "백엔드 개발자가 일하며 부딪히고 공부한 것을 적는 블로그입니다.",
  repository: "https://github.com/jon890/fos-study",
} as const;

/** 모든 화면의 공유 미리보기에 같게 들어갈 값. 화면이 openGraph 를 적으면 레이아웃의 값이 통째로 빠지므로 함께 펼친다. */
export const OPEN_GRAPH_COMMON = {
  siteName: SITE.name,
  locale: "ko_KR",
} as const;

/** 글 화면의 저자 표시와 구조화 데이터가 함께 쓴다. */
export const AUTHOR = {
  name: "jon890",
  url: "https://github.com/jon890",
} as const;

/** 화면별 제목과 검색 결과에 보이는 설명 */
export const PAGES = {
  latest: {
    title: "최신 글",
    description: "최근에 쓴 글부터 봅니다. 데이터베이스, Java, 배포, AI 서빙에서 배운 것을 적습니다.",
  },
  popular: {
    title: "인기 글",
    description:
      "가장 많이 읽힌 글을 모았습니다. 커넥션 풀 크기, JVM 튜닝, 카프카 파티션 설계 같은 글이 있습니다.",
  },
  topics: {
    title: "주제",
    description: "데이터베이스, AI, Java, 배포와 운영처럼 주제별로 글을 찾습니다.",
  },
  series: {
    title: "시리즈",
    description:
      "순서대로 읽으면 이해가 쌓이는 글 묶음입니다. GPU로 LLM 서빙하기, 쿠버네티스 기본기 등이 있습니다.",
  },
  glossary: {
    title: "용어 사전",
    description: "글에 나오는 용어를 뜻과 쓰인 자리로 찾아봅니다.",
  },
  about: {
    title: "소개",
    description: "FOS Study를 쓰는 사람과 글을 쓰는 방식을 소개합니다.",
  },
  contact: {
    title: "연락처",
    description: "틀린 내용을 알려 주시거나 이야기를 나누고 싶을 때 연락하는 방법입니다.",
  },
  privacy: {
    title: "개인정보처리방침",
    description: "FOS Study 블로그의 개인정보처리방침을 안내합니다.",
  },
} as const;

/** 공유할 때 보이는 제목. 브라우저 탭의 제목은 (blog)/layout.tsx 의 template 이 같은 모양으로 만든다. */
export function shareTitle(title: string): string {
  return `${title} | ${SITE.name}`;
}

/** 시리즈 이름은 글 머리의 `series` 값과 글자까지 같아야 한다. */
const SERIES_DESCRIPTIONS: Readonly<Record<string, string>> = {
  "GPU 로 LLM 서빙하기": "GPU 기초에서 시작해 배칭, 캐시, 라우팅까지 모델 서버를 한 층씩 올라갑니다.",
  "자바 백엔드 개발자를 위한 Python 입문":
    "문법, 의존성, 비동기를 자바에서 이미 아는 개념에 빗대어 익힙니다.",
  "AI 서빙 인프라: GPU부터 문서 파싱까지": "문서를 읽는 모델이 서버에서 어떻게 돌아가는지 밑바닥부터 봅니다.",
  "API Gateway를 제거하고 쿠버네티스로 직접 노출하기":
    "게이트웨이를 없앤 과정을 외부 트래픽이 Pod에 들어오는 길을 따라 적었습니다.",
  "백엔드 개발자를 위한 쿠버네티스 기본기":
    "컨테이너가 왜 필요한지부터 배포가 굴러가는 구조까지 차례로 익힙니다.",
  "Document Parser 구축·운영": "문서 파싱 서버를 만들고 운영하며 고친 기록입니다.",
  "PostgreSQL 실행 계획 읽기": "실행 계획의 한 줄 한 줄이 무엇을 말하는지 읽는 법을 익힙니다.",
};

/** 표에 없는 시리즈는 undefined 다. 화면은 그때 글 수만 보인다. */
export function getSeriesDescription(name: string): string | undefined {
  return Object.hasOwn(SERIES_DESCRIPTIONS, name) ? SERIES_DESCRIPTIONS[name] : undefined;
}
