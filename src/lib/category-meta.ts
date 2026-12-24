/**
 * 주제 정보. 이름, 설명, 색, 그림 종류가 주제마다 다른 값은 이 표에만 둔다.
 * 콘텐츠 저장소의 첫 폴더 이름으로 주제를 찾고, 표에 없는 폴더는 "그 밖의 글"(etc)로 묶는다.
 */

/** 대표 그림이 없는 글에 그릴 장면. 그리는 코드는 components/hall/ 이 갖는다. */
export type TopicScene =
  | "tree"
  | "agents"
  | "desk"
  | "heap"
  | "ship"
  | "chips"
  | "layers"
  | "queue"
  | "pool"
  | "log";

export interface Topic {
  name: string;
  description: string;
  /** 색 바탕과 표식에 쓰는 색. 흰 글자와의 명암비가 4.5:1 이상이고, 두 테마가 같다. */
  color: string;
  scene: TopicScene;
}

export const TOPICS = {
  database: {
    name: "데이터베이스",
    description: "인덱스와 실행 계획, 잠금, 커넥션 풀. 느린 쿼리의 원인을 엔진 안쪽에서 찾습니다.",
    color: "#1c47b0",
    scene: "tree",
  },
  AI: {
    name: "AI",
    description: "에이전트와 임베딩, 벡터 검색. 직접 만들어 쓰면서 알게 된 것을 적습니다.",
    color: "#8f2a2c",
    scene: "agents",
  },
  task: {
    name: "실무 기록",
    description: "일하면서 만들고 고친 것들입니다. 무엇을 골랐고 왜 그렇게 했는지 남깁니다.",
    color: "#0e665f",
    scene: "desk",
  },
  java: {
    name: "Java",
    description: "JVM과 스레드, 락, 스프링. 매일 쓰는 도구의 속을 들여다봅니다.",
    color: "#bf4b28",
    scene: "heap",
  },
  devops: {
    name: "배포와 운영",
    description: "컨테이너와 쿠버네티스, 프록시. 코드가 서버에서 살아 있는 동안의 이야기입니다.",
    color: "#3b5268",
    scene: "ship",
  },
  mlops: {
    name: "모델 서빙",
    description: "GPU와 vLLM, 배칭. 자바 백엔드 개발자의 눈으로 모델 서버를 봅니다.",
    color: "#562f5c",
    scene: "chips",
  },
  architecture: {
    name: "아키텍처",
    description: "경계를 나누고 실패를 견디는 설계. 패턴마다 얻는 것과 치르는 값을 함께 봅니다.",
    // 시안의 #a87420 은 흰 글자와 4.05:1 이라 같은 색조에서 어둡게 했다.
    color: "#9d6c1e",
    scene: "layers",
  },
  javascript: {
    name: "JavaScript",
    description: "이벤트 루프와 모듈, 제너레이터. Node.js가 일하는 순서를 정리합니다.",
    color: "#66722c",
    scene: "queue",
  },
  python: {
    name: "Python",
    description: "자바에 익숙한 사람이 파이썬 서버를 맡았을 때 걸리는 곳을 짚습니다.",
    color: "#2a6d8f",
    scene: "pool",
  },
  kafka: {
    name: "Kafka",
    description: "파티션과 오프셋, 리밸런스. 메시지를 잃지 않고 순서를 지키는 방법을 다룹니다.",
    color: "#2c323b",
    scene: "log",
  },
  etc: {
    name: "그 밖의 글",
    description: "네트워크, 리눅스, 관측, 알고리즘과 일하는 방식에 관한 글입니다.",
    color: "#75624f",
    scene: "desk",
  },
} as const satisfies Record<string, Topic>;

export type TopicKey = keyof typeof TOPICS;

const TOPIC_KEY_BY_FOLDER = new Map<string, TopicKey>(
  (Object.keys(TOPICS) as TopicKey[]).filter((key) => key !== "etc").map((key) => [key.toLowerCase(), key]),
);

/** 폴더 경로나 분류 이름을 주제로 바꾼다. 주소는 소문자로 정규화되므로 대소문자를 가리지 않는다. */
export function topicKeyOf(category: string): TopicKey {
  return TOPIC_KEY_BY_FOLDER.get(getTopLevelCategory(category).toLowerCase()) ?? "etc";
}

export function getTopic(category: string): Topic {
  return TOPICS[topicKeyOf(category)];
}

/*
 * 아래는 옛 배치의 화면이 쓰는 함수다. 새 코드에서는 getTopic 을 쓰고,
 * 새 디자인의 마지막 PR 에서 getTopLevelCategory 만 남기고 지운다.
 * 그때 PostSyncService 의 "모르는 분류" 경고는 TOPICS 를 기준으로 바꾼다.
 */

export type CanonicalCategory =
  | "ai"
  | "algorithm"
  | "db"
  | "devops"
  | "java"
  | "js"
  | "react"
  | "next"
  | "system";

const RAW_TO_CANONICAL: Record<string, CanonicalCategory> = {
  // raw → canonical (기존)
  AI: "ai",
  algorithm: "algorithm",
  database: "db",
  redis: "db",
  devops: "devops",
  java: "java",
  javascript: "js",
  html: "js",
  css: "js",
  react: "react",
  next: "next",
  // canonical → canonical self-map (Footer / 직접 호출 안전망)
  ai: "ai",
  db: "db",
  js: "js",
  // algorithm/devops/java/react/next 는 raw 값과 canonical 값이 동일하므로 위 라인이 그대로 self-map 역할
  system: "system",
};

function normalizeCategoryKey(raw: string): string {
  return raw.trim();
}

function getTopLevelCategory(raw: string): string {
  return normalizeCategoryKey(raw).split("/")[0] ?? "";
}

function getKnownCanonicalCategory(raw: string): CanonicalCategory | undefined {
  const key = normalizeCategoryKey(raw);
  return RAW_TO_CANONICAL[key] ?? RAW_TO_CANONICAL[getTopLevelCategory(key)];
}

export function isKnownCategoryKey(raw: string): boolean {
  const key = normalizeCategoryKey(raw);
  return key in RAW_TO_CANONICAL || getTopLevelCategory(key) in RAW_TO_CANONICAL;
}

export function toCanonicalCategory(raw: string): CanonicalCategory {
  return getKnownCanonicalCategory(raw) ?? "system";
}

export function getCategoryLabel(raw: string): string {
  const key = normalizeCategoryKey(raw);
  if (!key) return "system";
  return getKnownCanonicalCategory(key) ?? key;
}

/** 카테고리별 생성 이미지가 쓰는 oklch hue (degrees) */
const CANONICAL_TO_HUE: Record<CanonicalCategory, number> = {
  ai: 285,
  algorithm: 25,
  db: 55,
  devops: 145,
  java: 180,
  js: 90,
  react: 220,
  next: 0,
  system: 250,
};

export function getCategoryHue(raw: string): number {
  const knownCategory = getKnownCanonicalCategory(raw);
  if (knownCategory) return CANONICAL_TO_HUE[knownCategory];

  const topLevel = getTopLevelCategory(raw);
  if (!topLevel) return CANONICAL_TO_HUE.system;

  let hash = 2166136261;
  for (const character of topLevel) {
    hash ^= character.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) % 360;
}

/** 글자에 쓰는 주제 색. 어두운 테마에서는 globals.css 의 --topic-ink 비율만큼 밝혀 읽히게 한다. */
export function getCategoryColor(raw: string): string {
  return `color-mix(in oklab, ${getTopic(raw).color} var(--topic-ink), var(--topic-mix))`;
}
