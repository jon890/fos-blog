import { NextRequest } from "next/server";
import logger from "@/lib/logger";
import { decodePathSegment } from "@/lib/path-utils";
import { getRepositories } from "@/infra/db/repositories";
import { getTopic, topicKeyOf } from "@/lib/category-meta";
import { ogQueryFailedResponse } from "@/lib/og";
import { fullCover, renderShareImage } from "@/lib/og/share-image";

export const runtime = "nodejs";
export const revalidate = 60;

const log = logger.child({ module: "app/api/og/category" });

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path: segments } = await params;
  const decoded = segments.map(decodePathSegment);
  if (decoded.length === 0) {
    return new Response("Not Found", { status: 404 });
  }
  const folderPath = decoded.join("/");

  let postCount: number;
  try {
    const { folder, post } = getRepositories();
    const [contents, crossPosts] = await Promise.all([
      folder.getFolderContents(folderPath),
      post.getCrossCategoryPosts(folderPath),
    ]);
    // 주제 화면이 보이는 글과 같게, 하위 폴더의 글과 이 폴더를 함께 적은 다른 폴더의 글까지 센다.
    const inSubfolders = contents.folders.reduce((sum, { count = 0 }) => sum + count, 0);
    postCount = contents.posts.length + inSubfolders + crossPosts.length;
  } catch (e) {
    log.warn(
      {
        component: "og-category",
        operation: "countPosts",
        folderPath,
        err: e instanceof Error ? e : new Error(String(e)),
      },
      "folder posts fetch failed"
    );
    return ogQueryFailedResponse();
  }

  const topic = getTopic(folderPath);
  // 주제 화면처럼 주제의 첫 화면만 주제 이름과 설명을 쓰고, 나머지는 폴더 이름을 쓴다.
  const isTopicPage = decoded.length === 1 && topicKeyOf(folderPath) !== "etc";
  const countLabel = `글 ${postCount.toLocaleString("ko")}편`;

  try {
    return await renderShareImage({
      title: isTopicPage ? topic.name : decoded[decoded.length - 1],
      description: isTopicPage ? topic.description : undefined,
      meta: isTopicPage ? [countLabel] : [topic.name, countLabel],
      background: topic.color,
      draw: fullCover({
        title: "",
        path: folderPath.toLowerCase(),
        background: topic.color,
        topicScene: topic.scene,
      }),
    });
  } catch (e) {
    log.error(
      {
        component: "og-category",
        operation: "renderShareImage",
        folderPath,
        err: e instanceof Error ? e : new Error(String(e)),
      },
      "OG image render failed"
    );
    return new Response("Internal Server Error", { status: 500 });
  }
}
