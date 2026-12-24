import { getRepositories } from "@/infra/db/repositories";
import { isBuildPrerender } from "@/lib/build-prerender";
import { TOPICS, topicKeyOf, type TopicKey } from "@/lib/category-meta";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og";
import { coverPicture, OG_TOKENS, renderShareImage } from "@/lib/og/share-image";
import { PAGES, shareTitle } from "@/lib/site";

export const runtime = "nodejs";
export const revalidate = 60;
export const size = { width: OG_WIDTH, height: OG_HEIGHT };
export const contentType = "image/png";
export const alt = shareTitle(PAGES.topics.title);

const COLUMNS = 3;
/** 오른쪽 끝에 붙는 그림 칸의 폭. 글이 쓰는 왼쪽 자리와 겹치지 않는다. */
const TILE_WIDTH = 160;

/** 글이 있는 주제를 글이 많은 순서로 채운다. */
function topicTiles(topics: readonly TopicKey[]) {
  const rows = Math.max(1, Math.ceil(topics.length / COLUMNS));
  const frame = { width: TILE_WIDTH, height: OG_HEIGHT / rows };
  return topics.map((key, index) => {
    const { name, color, scene } = TOPICS[key];
    const left = OG_WIDTH - TILE_WIDTH * (COLUMNS - (index % COLUMNS));
    const top = Math.floor(index / COLUMNS) * frame.height;
    return coverPicture({ title: name, path: key, background: color, topicScene: scene }, frame, left, top);
  });
}

// 조회하거나 그리지 못하면 잡지 않고 던진다. 앞서 만든 이미지가 있으면 그대로 나간다.
export default async function CategoriesOgImage() {
  if (isBuildPrerender()) return new Response(null);

  const { category } = getRepositories();
  const categories = await category.getCategories();
  const topics = [...new Set(categories.map(({ name }) => topicKeyOf(name)))];
  const postCount = categories.reduce((sum, { count }) => sum + count, 0);

  return renderShareImage({
    title: PAGES.topics.title,
    description: PAGES.topics.description,
    meta: [`글 ${postCount.toLocaleString("ko")}편`],
    background: OG_TOKENS.field,
    draw: () => topicTiles(topics),
  });
}
