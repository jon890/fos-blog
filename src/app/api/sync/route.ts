import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { syncGitHubToDatabase } from "@/lib/sync-github";
import logger from "@/lib/logger";
import { env } from "@/env";

const log = logger.child({ module: "api/sync" });

// 동기화 API - 수동 호출 또는 cron job에서 사용
// 파일 동기화와 제목·요약 파생 필드 보정을 항상 함께 수행
export async function POST(request: Request) {
  // API 키 검증 (선택사항)
  const authHeader = request.headers.get("authorization");
  const apiKey = env.SYNC_API_KEY;

  if (apiKey && authHeader !== `Bearer ${apiKey}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let postsDeactivated = false;

  try {
    const syncResult = await syncGitHubToDatabase({
      onPostsDeactivated: () => {
        postsDeactivated = true;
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
      { status: 500 }
    );
  } finally {
    // 지운 글은 자기 페이지뿐 아니라 사이드바, 목록, 관련 글, sitemap 에도 나오므로 전체를 비운다.
    // 비활성화한 뒤 다른 단계가 실패해도 글은 이미 내려갔으므로 비운다.
    if (postsDeactivated) revalidatePath("/", "layout");
  }
}

// GET 요청으로도 동기화 가능 (개발 편의성)
export async function GET(request: Request) {
  return POST(request);
}
