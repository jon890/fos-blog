/**
 * 홈의 문구. 글 수와 페이지 수는 데이터에서 받아 넣는다.
 * 사이트 전체가 함께 쓰는 문구는 lib/site.ts, 주제의 이름과 설명은 lib/category-meta.ts 에 있다.
 */

const NATIVE_COUNTS = ["한", "두", "세", "네", "다섯", "여섯"];

/** "세 장" 처럼 단위 앞에 쓰는 우리말 수 */
const countWord = (count: number) => NATIVE_COUNTS[count - 1] ?? String(count);

export const HOME_COPY = {
  /** 줄마다 한 항목 */
  headline: ["왜 그렇게 돌아가는지", "끝까지 따라갑니다"],
  intro:
    "커넥션 풀이 바닥나는 순간부터 GPU가 쉬는 이유까지. 백엔드 개발자가 일하며 부딪히고 공부한 것을 적습니다.",
  scenePicker: "그림 고르기",
  scenes: { find: "글 찾기", pile: "쌓인 기록", queue: "밀린 요청" },
  find: {
    about: (postCount: number, depth: number) =>
      `이 블로그의 글 ${postCount.toLocaleString("ko")}편을 날짜 순서로 B+Tree에 넣었습니다. 랙 하나가 페이지, 서랍 하나가 글입니다. 어떤 글이든 페이지 ${countWord(depth)} 장이면 찾습니다.`,
    empty: "글을 쓰면 날짜 순서로 B+Tree에 넣습니다. 랙 하나가 페이지, 서랍 하나가 글입니다.",
    pages: { root: "뿌리 페이지", middle: "중간 페이지", leaf: "리프 페이지" },
    branch: (order: number) => `${order}번째 갈래`,
    next: "다른 글 찾기",
  },
  pile: {
    about: "한 줄이 주제 하나, 한 칸이 한 달입니다. 글을 한 편 쓸 때마다 한 장씩 뒤에 덧붙습니다.",
    month: (year: number, month: number) => `${year}년 ${month}월에`,
    count: (count: number) => `${count}편`,
    written: "을 썼습니다. 그달에 가장 많이 읽힌 글:",
  },
  queue: {
    about: "스레드 여섯 개가 요청을 받아 DB 응답을 기다립니다. DB가 느려지면 대기열이 차고, 넘친 요청은 거절됩니다.",
    waiting: "대기",
    working: "처리 중",
    rejected: "거절",
    response: "응답",
    seconds: (value: string) => `${value}초`,
    slowDown: "DB를 느리게 만들기",
    restore: "DB를 원래대로",
  },
  relatedPost: "이 그림을 다룬 글:",
  recent: {
    title: "새로 쓴 글",
    all: (postCount: number) => `글 ${postCount.toLocaleString("ko")}편 모두 보기`,
    empty: "아직 등록된 글이 없습니다.",
  },
  popular: { title: "많이 읽은 글", all: "인기 글 모두 보기" },
  topics: "주제",
  series: {
    title: "순서대로 읽는 시리즈",
    count: (count: number) => `모두 ${count}편`,
  },
};
