import { eq, and, sql, inArray, desc, asc } from "drizzle-orm";
import { posts, visitLogs, visitStats } from "../schema";
import { isListed } from "../unlisted-posts";
import { BaseRepository } from "./BaseRepository";
import logger from "@/lib/logger";

const log = logger.child({ module: "infra/db/repositories/VisitRepository" });

// sv-SE 로케일은 날짜를 DB 의 date 형식과 같은 YYYY-MM-DD 로 쓴다.
const visitDateFormat = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** 한국 시간 기준 오늘 날짜(YYYY-MM-DD). 방문을 저장할 때와 셀 때 함께 쓴다. */
function getTodayVisitDate(): string {
  return visitDateFormat.format(new Date());
}

/**
 * 지금 기록하고 있는 방문. 요청마다 Repository 를 새로 만들어 모듈에 둔다.
 * visit_logs 에 고유 제약이 없어, 같은 방문이 동시에 오면 모두 "기록 없음"을 보고 겹쳐 센다.
 */
const recordingVisits = new Set<string>();

export class VisitRepository extends BaseRepository {
  /**
   * 방문 기록 처리 (한국 시간 하루 1회 IP 기반 중복 방지)
   * @returns 새로운 방문이면 true, 이미 기록됐거나 같은 방문을 기록하는 중이면 false
   */
  async recordVisit(pagePath: string, ipHash: string): Promise<boolean> {
    const today = getTodayVisitDate();
    // DB 처럼 경로의 대소문자를 구분하지 않는다.
    const visitKey = `${today} ${ipHash} ${pagePath.toLowerCase()}`;
    if (recordingVisits.has(visitKey)) return false;
    recordingVisits.add(visitKey);

    try {
      const existing = await this.db
        .select({ id: visitLogs.id })
        .from(visitLogs)
        .where(and(eq(visitLogs.pagePath, pagePath), eq(visitLogs.ipHash, ipHash), eq(visitLogs.visitedDate, today)))
        .limit(1);

      if (existing.length > 0) {
        return false;
      }

      await this.db.insert(visitLogs).values({
        pagePath,
        ipHash,
        visitedDate: today,
      });

      // 집계 테이블 UPSERT (있으면 +1, 없으면 새로 생성)
      await this.db
        .insert(visitStats)
        .values({
          pagePath,
          visitCount: 1,
        })
        .onDuplicateKeyUpdate({
          set: {
            visitCount: sql`${visitStats.visitCount} + 1`,
          },
        });

      return true;
    } catch (error) {
      log.error({ err: error instanceof Error ? error : new Error(String(error)) }, "방문 기록 실패");
      return false;
    } finally {
      recordingVisits.delete(visitKey);
    }
  }

  async getVisitCount(pagePath: string): Promise<number> {
    try {
      const result = await this.db
        .select({ visitCount: visitStats.visitCount })
        .from(visitStats)
        .where(eq(visitStats.pagePath, pagePath))
        .limit(1);

      return result[0]?.visitCount ?? 0;
    } catch {
      return 0;
    }
  }

  async getTotalVisitCount(): Promise<number> {
    try {
      const result = await this.db
        .select({
          total: sql<number>`COALESCE(SUM(${visitStats.visitCount}), 0)`,
        })
        .from(visitStats);

      return result[0]?.total ?? 0;
    } catch {
      return 0;
    }
  }

  async getPostVisitCounts(pagePaths: string[]): Promise<Record<string, number>> {
    if (pagePaths.length === 0) return {};

    try {
      const results = await this.db
        .select({
          pagePath: visitStats.pagePath,
          visitCount: visitStats.visitCount,
        })
        .from(visitStats)
        .where(inArray(visitStats.pagePath, pagePaths));

      // DB 는 경로의 대소문자를 구분하지 않아, 기록된 경로의 대소문자가 물어본 경로와 다를 수 있다.
      const countByPath = new Map(results.map((row) => [row.pagePath.toLowerCase(), row.visitCount]));
      const counts: Record<string, number> = {};
      for (const path of pagePaths) {
        const count = countByPath.get(path.toLowerCase());
        if (count !== undefined) counts[path] = count;
      }
      return counts;
    } catch {
      return {};
    }
  }

  /**
   * 많이 본 순서의 경로. 목록에서 뺀 글은 넣지 않는다. 글이 있으면 글의 경로로 돌려준다.
   * 방문 기록에는 처음 열린 주소의 대소문자가 남아, 그대로 돌려주면 호출한 쪽이 글을 찾지 못해 목록에서 빠진다.
   */
  async getPopularPostPathsOffset(params: {
    limit: number;
    offset: number;
  }): Promise<Array<{ path: string; visitCount: number }>> {
    const { limit, offset } = params;
    try {
      const results = await this.db
        .select({
          pagePath: visitStats.pagePath,
          postPath: posts.path,
          visitCount: visitStats.visitCount,
        })
        .from(visitStats)
        .leftJoin(posts, eq(posts.path, visitStats.pagePath))
        .where(isListed(visitStats.pagePath))
        .orderBy(desc(visitStats.visitCount), asc(visitStats.pagePath))
        .limit(limit)
        .offset(offset);
      return results.map((r) => ({ path: r.postPath ?? r.pagePath, visitCount: r.visitCount }));
    } catch (error) {
      log.error(
        {
          component: "repo.visit",
          operation: "getPopularPostPathsOffset",
          err: error instanceof Error ? error : new Error(String(error)),
        },
        "failed to fetch popular posts offset",
      );
      throw error;
    }
  }

  async getPopularPostPathsTotal(): Promise<number> {
    try {
      const result = await this.db
        .select({ total: sql<number>`COUNT(*)` })
        .from(visitStats)
        .where(isListed(visitStats.pagePath));
      return Number(result[0]?.total ?? 0);
    } catch (error) {
      log.error(
        {
          component: "repo.visit",
          operation: "getPopularPostPathsTotal",
          err: error instanceof Error ? error : new Error(String(error)),
        },
        "failed to count popular posts",
      );
      throw error;
    }
  }

  async getTodayVisitorCount(): Promise<number> {
    try {
      const today = getTodayVisitDate();

      const result = await this.db
        .select({
          count: sql<number>`COUNT(DISTINCT ${visitLogs.ipHash})`,
        })
        .from(visitLogs)
        .where(eq(visitLogs.visitedDate, today));

      return result[0]?.count ?? 0;
    } catch {
      return 0;
    }
  }
}
