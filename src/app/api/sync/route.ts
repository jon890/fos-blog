import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { syncGitHubToDatabase } from "@/lib/sync-github";
import logger from "@/lib/logger";
import { env } from "@/env";

const log = logger.child({ module: "api/sync" });

// 동기화 API - 글 저장소의 push 웹훅이 홈서버의 작업을 거쳐 부른다. 수동으로도 부른다
// 파일 동기화와 제목·요약 파생 필드 보정을 항상 함께 수행
export async function POST(request: Request) {
  // API 키 검증 (선택사항)
  const authHeader = request.headers.get("authorization");
  const apiKey = env.SYNC_API_KEY;

  if (apiKey && authHeader !== `Bearer ${apiKey}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let postsChanged = false;

  try {
    const syncResult = await syncGitHubToDatabase({
      onPostsChanged: () => {
        postsChanged = true;
      },
    });

    return NextResponse.json({
      success: true,
      message: syncResult.upToDate ? "Already up to date" : "Sync completed successfully",
      commitSha: syncResult.commitSha,
      files: {
        added: syncResult.added,
        updated: syncResult.updated,
        deleted: syncResult.deleted,
      },
      titles: syncResult.titles,
      descriptions: syncResult.descriptions,
      glossary: syncResult.glossary,
    });
  } catch (error) {
    log.error({ err: error instanceof Error ? error : new Error(String(error)) }, "Sync error");
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 },
    );
  } finally {
    // 글은 자기 페이지뿐 아니라 사이드바, 목록, 관련 글, sitemap 에도 나오므로 전체를 비운다.
    // 추가와 수정에도 비운다. 캐시된 404 를 Next 가 백그라운드에서 다시 만들면 살아난 페이지에 noindex 가 남는다.
    // 글을 바꾼 뒤 다른 단계가 실패해도 DB 는 이미 바뀌었으므로 비운다.
    if (postsChanged) revalidatePath("/", "layout");
  }
}

// GET 요청으로도 동기화 가능 (개발 편의성)
export async function GET(request: Request) {
  return POST(request);
}
