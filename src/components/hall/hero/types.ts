/** 첫 화면 그림이 쓰는 글 한 편. 그리는 데 필요한 값만 담는다. */
export interface HeroPost {
  title: string;
  href: string;
  /** HeroTopic 의 key */
  topic: string;
  /** 쓴 날짜. YYYY-MM-DD */
  date: string;
}

export interface HeroTopic {
  key: string;
  label: string;
  /** 서랍 불빛과 줄 머리에 쓰는 색 */
  lamp: string;
  /** 쌓인 기록에서 이 주제를 눌렀을 때 갈 주소 */
  href?: string;
}

export type HeroSceneName = "find" | "pile" | "queue";

/** 글 찾기: 뿌리부터 리프까지 페이지를 한 장씩 읽는다. */
export interface FindProgress {
  kind: "find";
  post: HeroPost;
  /** 찾는 데 읽어야 하는 페이지 수. 트리의 깊이와 같다. */
  depth: number;
  /** 지금까지 읽은 페이지 수. 1 이면 뿌리만 읽었고, depth 와 같으면 글을 찾았다. */
  pagesRead: number;
  /** 뿌리부터 차례로 몇 번째 갈래를 골랐는지. 1 부터 센다. */
  branches: readonly number[];
}

/** 쌓인 기록: 강조한 달이 바뀔 때마다 알린다. */
export interface PileProgress {
  kind: "pile";
  /** YYYY-MM */
  month: string;
  count: number;
  /** 그달의 글 가운데 posts 에서 가장 앞에 있던 글 */
  topPost: HeroPost;
}

export interface QueueProgress {
  kind: "queue";
  waiting: number;
  working: number;
  rejected: number;
  /** 최근에 끝난 요청이 기다린 시간의 평균(초) */
  averageSeconds: number;
  databaseSlow: boolean;
}

export type HeroProgress = FindProgress | PileProgress | QueueProgress;

/** 그림에서 가리킨 것 */
export type HeroTarget =
  | { kind: "post"; post: HeroPost }
  | { kind: "month"; topic: HeroTopic; month: string; count: number };

/** 그림 위에 띄우는 이름표. 좌표는 그림 틀의 왼쪽 위를 기준으로 한 CSS 픽셀이다. */
export interface HeroLabel {
  target: HeroTarget;
  x: number;
  y: number;
  opacity: number;
}
