import { NextRequest, NextResponse } from "next/server";
import { getRepositories } from "@/infra/db/repositories";
import logger from "@/lib/logger";

const log = logger.child({ module: "app/api/search/paths" });

/** 검색어에 맞는 모든 글의 경로. 글 목록의 입력칸이 쓴다. 검색 창은 관련도 순서의 `/api/search` 를 쓴다. */
export async function GET(request: NextRequest): Promise<Response> {
  const query = request.nextUrl.searchParams.get("q") ?? "";
  if (!query.trim()) return NextResponse.json({ paths: [] });

  try {
    const paths = await getRepositories().post.searchPostPaths(query);
    return NextResponse.json({ paths });
  } catch (error) {
    log.error(
      {
        component: "api.search.paths",
        operation: "GET",
        err: error instanceof Error ? error : new Error(String(error)),
      },
      "글 목록에서 찾기 실패",
    );
    return NextResponse.json({ error: "Search failed" }, { status: 500 });
  }
}
