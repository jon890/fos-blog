import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getRepositories } from "@/infra/db/repositories";
import logger from "@/lib/logger";
import { getClientIp, rateLimit } from "@/middleware/rateLimit";

const log = logger.child({ module: "app/api/visit" });

const MAX_PATH_LENGTH = 300;
const POST_PREFIX = "/posts/";

/**
 * 블로그 화면이 보낸 요청인지 본다.
 * 다른 사이트의 요청은 브라우저가 붙이는 `Sec-Fetch-Site` 로 가린다. 스크립트가 이 헤더를 바꿀 수 없다.
 * 이 헤더가 없는 오래된 브라우저는 JSON 본문을 요구해 막는다. 다른 사이트가 JSON 을 보내려면
 * 브라우저가 먼저 허락을 묻는데(CORS preflight) 이 API 는 허락하지 않는다.
 */
function isFromBlogPage(request: NextRequest): boolean {
  const site = request.headers.get("sec-fetch-site");
  if (site !== null && site !== "same-origin") return false;
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  return mediaType === "application/json";
}

async function readPathname(request: NextRequest): Promise<string | null> {
  try {
    const body = await request.json();
    return typeof body?.pathname === "string" ? body.pathname : null;
  } catch {
    return null;
  }
}

/** 방문을 셀 화면의 `visit_stats.page_path`. 셀 화면이 아니면 null 이다. */
async function resolvePagePath(pathname: string): Promise<string | null> {
  if (pathname.length > MAX_PATH_LENGTH) return null;
  if (pathname === "/") return "/";
  if (!pathname.startsWith(POST_PREFIX)) return null;

  let postPath: string;
  try {
    postPath = decodeURIComponent(pathname.slice(POST_PREFIX.length));
  } catch {
    return null;
  }
  const postId = await getRepositories().post.getPostId(postPath);
  return postId === null ? null : postPath;
}

/**
 * POST /api/visit - 방문 기록. 홈과 글 화면이 열리면 VisitReporter 가 부른다.
 * 세지 않는 화면이어도 204 로 답한다. 주소가 긴 글처럼 정상으로 연 화면에서도 생기는 일이다.
 */
export async function POST(request: NextRequest) {
  // proxy.ts 는 /api 요청에 실행되지 않으므로 여기서 직접 제한한다.
  const limitResponse = rateLimit(request);
  if (limitResponse) return limitResponse;

  if (!isFromBlogPage(request)) return new NextResponse(null, { status: 403 });

  const pathname = await readPathname(request);
  if (pathname === null) return new NextResponse(null, { status: 400 });

  try {
    const pagePath = await resolvePagePath(pathname);
    if (pagePath !== null) {
      const ipHash = createHash("sha256").update(getClientIp(request)).digest("hex");
      await getRepositories().visit.recordVisit(pagePath, ipHash);
    }
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    log.error(
      {
        component: "api.visit",
        operation: "recordVisit",
        pathname,
        err: error instanceof Error ? error : new Error(String(error)),
      },
      "방문 기록 실패"
    );
    return new NextResponse(null, { status: 500 });
  }
}

// GET /api/visit - 조회수 조회
export async function GET(request: NextRequest) {
  try {
    const { visit } = getRepositories();
    const searchParams = request.nextUrl.searchParams;
    const path = searchParams.get("path");
    const paths = searchParams.get("paths");
    const total = searchParams.get("total");

    if (total === "true") {
      const [totalCount, todayCount] = await Promise.all([
        visit.getTotalVisitCount(),
        visit.getTodayVisitorCount(),
      ]);
      return NextResponse.json({ totalCount, todayCount });
    }

    if (paths) {
      const pathList = paths.split(",").map((p) => p.trim());
      const counts = await visit.getPostVisitCounts(pathList);
      return NextResponse.json({ counts });
    }

    if (path) {
      const count = await visit.getVisitCount(path);
      return NextResponse.json({ count });
    }

    const totalCount = await visit.getTotalVisitCount();
    return NextResponse.json({ totalCount });
  } catch (error) {
    log.error({ err: error instanceof Error ? error : new Error(String(error)) }, "조회수 조회 실패");
    return NextResponse.json(
      { error: "조회수 조회에 실패했습니다." },
      { status: 500 }
    );
  }
}
