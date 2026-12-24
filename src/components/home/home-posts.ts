import type { HeroPost, HeroTopic } from "@/components/hall/hero/types";
import type { PostData } from "@/infra/db/types";
import { TOPICS, topicKeyOf, type TopicKey } from "@/lib/category-meta";
import { formatDate } from "@/lib/date-utils";

/** 서랍 불빛과 줄 머리의 색. 작은 칸에서 구분되도록 주제 색보다 밝다. */
const TOPIC_LAMPS: Record<TopicKey, string> = {
  database: "#4f86ff",
  AI: "#e8553f",
  task: "#1fa08f",
  java: "#ef8a34",
  devops: "#6f8ba6",
  mlops: "#a866b8",
  architecture: "#e0a62b",
  javascript: "#a3b23c",
  python: "#3fa3cf",
  kafka: "#39434f",
  etc: "#a58d74",
};

type HomePost = Pick<PostData, "title" | "path" | "category" | "createdAt">;

export const postHref = (path: string) => `/posts/${path.split("/").map(encodeURIComponent).join("/")}`;

/** 표에 없는 폴더를 묶은 "그 밖의 글" 은 화면이 따로 없어 주제 목록의 그 자리로 보낸다. */
export const topicHref = (key: TopicKey) =>
  key === "etc" ? "/categories#etc" : `/category/${key.toLowerCase()}`;

/** 많이 읽은 글부터 놓는다. 읽은 수가 같으면 받은 순서를 지킨다. */
export function sortByVisits<T extends { path: string }>(
  posts: readonly T[],
  visits: ReadonlyMap<string, number>,
): T[] {
  return [...posts].sort((a, b) => (visits.get(b.path) ?? 0) - (visits.get(a.path) ?? 0));
}

/** 첫 화면 그림에 보낼 값만 남긴다. 글 수만큼 화면에 실려 가므로 더 담지 않는다. */
export function toHeroPosts(posts: readonly HomePost[]): HeroPost[] {
  return posts.map(({ title, path, category, createdAt }) => ({
    title,
    href: postHref(path),
    topic: topicKeyOf(category),
    date: formatDate(createdAt).replaceAll(".", "-"),
  }));
}

export interface TopicCount {
  key: TopicKey;
  count: number;
}

/** 글이 있는 주제를 글이 많은 순서로 센다. "그 밖의 글" 은 언제나 끝에 둔다. */
export function countTopics(posts: readonly Pick<HomePost, "category">[]): TopicCount[] {
  const counts = new Map<TopicKey, number>();
  for (const { category } of posts) {
    const key = topicKeyOf(category);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return Array.from(counts, ([key, count]) => ({ key, count })).sort(
    (a, b) => Number(a.key === "etc") - Number(b.key === "etc") || b.count - a.count,
  );
}

export function toHeroTopics(topics: readonly TopicCount[]): HeroTopic[] {
  return topics.map(({ key }) => ({
    key,
    label: TOPICS[key].name,
    lamp: TOPIC_LAMPS[key],
    href: topicHref(key),
  }));
}
