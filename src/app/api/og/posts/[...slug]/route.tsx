import { NextRequest } from "next/server";
import logger from "@/lib/logger";
import { decodePathSegment } from "@/lib/path-utils";
import { getRepositories, PostRepository } from "@/infra/db/repositories";
import { getTopic } from "@/lib/category-meta";
import { formatDate } from "@/lib/date-utils";
import { extractTitle } from "@/lib/markdown";
import { ogQueryFailedResponse } from "@/lib/og";
import { fullCover, renderShareImage } from "@/lib/og/share-image";
import { renderSiteImage } from "@/lib/og/site-image";

export const runtime = "nodejs";
export const revalidate = 60;

const log = logger.child({ module: "app/api/og/posts" });

type FoundPost = NonNullable<Awaited<ReturnType<PostRepository["getPost"]>>>;

/** 글 화면의 날짜와 같은 모양. 예: 2026년 12월 3일 */
function dateLabel(value: FoundPost["post"]["createdAt"]): string {
  const [year, month, day] = formatDate(value).split(".");
  return year ? `${year}년 ${Number(month)}월 ${Number(day)}일` : "";
}

function renderPostImage({ post, content }: FoundPost): Promise<Response> {
  const topic = getTopic(post.category);
  const title = extractTitle(content) ?? post.title;
  return renderShareImage({
    title,
    meta: [topic.name, dateLabel(post.createdAt)].filter(Boolean),
    background: topic.color,
    draw: fullCover({ title, path: post.path, background: topic.color, topicScene: topic.scene }),
  });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await params;
  const decoded = slug.map(decodePathSegment).join("/");

  let data: FoundPost | null;
  try {
    const { post } = getRepositories();
    data = await post.getPost(decoded);
  } catch (e) {
    log.warn(
      {
        component: "og-post",
        operation: "getPost",
        slug: decoded,
        err: e instanceof Error ? e : new Error(String(e)),
      },
      "post fetch failed"
    );
    return ogQueryFailedResponse();
  }

  try {
    return data ? await renderPostImage(data) : await renderSiteImage();
  } catch (e) {
    log.error(
      {
        component: "og-post",
        operation: "renderShareImage",
        slug: decoded,
        err: e instanceof Error ? e : new Error(String(e)),
      },
      "OG image render failed"
    );
    return new Response("Internal Server Error", { status: 500 });
  }
}
