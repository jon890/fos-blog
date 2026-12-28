import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, like, type SQL } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { VisitRepository } from "./VisitRepository";
import type { DbInstance } from "./BaseRepository";
import { visitLogs, visitStats } from "../schema";
import { createTestDatabase, migrateTestDatabase } from "../test-utils";

const mockLog = vi.hoisted(() => ({
  error: vi.fn(),
  warn: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  default: {
    child: vi.fn().mockReturnValue(mockLog),
  },
}));

function makeDb(rows: unknown[] = []) {
  return {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    offset: vi.fn().mockResolvedValue(rows),
  };
}

function makeDbForTotal(rows: unknown[], shouldThrow = false) {
  if (shouldThrow) {
    return {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockRejectedValue(new Error("DB error")),
    };
  }
  return {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue(rows),
  };
}

describe("VisitRepository.getPopularPostPathsOffset", () => {
  beforeEach(() => vi.clearAllMocks());

  it("offset=0 일 때 상위 rows 반환", async () => {
    const rows = [{ pagePath: "/posts/a", visitCount: 10 }];
    const db = makeDb(rows);
    const repo = new VisitRepository(db as unknown as DbInstance);
    const result = await repo.getPopularPostPathsOffset({ limit: 10, offset: 0 });
    expect(result).toHaveLength(1);
    expect(result[0].path).toBe("/posts/a");
    expect(result[0].visitCount).toBe(10);
  });

  it("방문 기록과 글의 경로가 대소문자만 다르면 글의 경로로 돌려준다", async () => {
    const db = makeDb([
      { pagePath: "java/a.md", postPath: "Java/a.md", visitCount: 10 },
      { pagePath: "/", postPath: null, visitCount: 7 },
    ]);
    const repo = new VisitRepository(db as unknown as DbInstance);
    expect(await repo.getPopularPostPathsOffset({ limit: 10, offset: 0 })).toEqual([
      { path: "Java/a.md", visitCount: 10 },
      { path: "/", visitCount: 7 },
    ]);
  });

  it("offset=20 일 때 offset 체인 호출", async () => {
    const db = makeDb([]);
    const repo = new VisitRepository(db as unknown as DbInstance);
    await repo.getPopularPostPathsOffset({ limit: 10, offset: 20 });
    expect(db.offset).toHaveBeenCalledWith(20);
  });

  it("목록에서 뺀 폴더의 방문 기록은 인기 글 순위와 전체 수의 조건에서 모두 거른다", async () => {
    const list = makeDb([]);
    const total = makeDbForTotal([{ total: "0" }]);
    await new VisitRepository(list as unknown as DbInstance).getPopularPostPathsOffset({ limit: 10, offset: 0 });
    await new VisitRepository(total as unknown as DbInstance).getPopularPostPathsTotal();

    for (const { where } of [list, total]) {
      expect(new MySqlDialect().sqlToQuery(where.mock.calls[0][0]).sql).toContain(
        "LOWER(SUBSTRING_INDEX(`visit_stats`.`page_path`, '/', 1)) not in",
      );
    }
  });
});

describe("VisitRepository.getPostVisitCounts", () => {
  it("방문 기록과 글의 경로가 대소문자만 달라도 물어본 경로로 조회수를 돌려준다", async () => {
    const where = vi.fn().mockResolvedValue([{ pagePath: "java/a.md", visitCount: 3 }]);
    const db = { select: vi.fn().mockReturnThis(), from: vi.fn().mockReturnThis(), where };
    const repo = new VisitRepository(db as unknown as DbInstance);
    expect(await repo.getPostVisitCounts(["Java/a.md", "Java/b.md"])).toEqual({ "Java/a.md": 3 });
  });
});

describe("VisitRepository.getPopularPostPathsTotal", () => {
  beforeEach(() => vi.clearAllMocks());

  it("합계 숫자 반환", async () => {
    const db = makeDbForTotal([{ total: "42" }]);
    const repo = new VisitRepository(db as unknown as DbInstance);
    const total = await repo.getPopularPostPathsTotal();
    expect(total).toBe(42);
  });

  it("DB 에러 시 throw", async () => {
    const db = makeDbForTotal([], true);
    const repo = new VisitRepository(db as unknown as DbInstance);
    await expect(repo.getPopularPostPathsTotal()).rejects.toThrow("DB error");
  });

  it("DB 에러 시 logger.error 호출 (구조화 4-field)", async () => {
    const db = makeDbForTotal([], true);
    const repo = new VisitRepository(db as unknown as DbInstance);
    await expect(repo.getPopularPostPathsTotal()).rejects.toThrow();
    expect(mockLog.error).toHaveBeenCalledWith(
      expect.objectContaining({
        component: "repo.visit",
        operation: "getPopularPostPathsTotal",
        err: expect.any(Error),
      }),
      expect.any(String),
    );
  });
});

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("VisitRepository 의 인기 글 MySQL", () => {
  const name = "test-fixtures-popular";
  // 다른 기록보다 앞에 오도록 큰 조회수를 쓴다.
  const top = 2_000_000_000;
  let fixture: Awaited<ReturnType<typeof createTestDatabase>> | undefined;

  const deleteFixtures = () => fixture!.db.delete(visitStats).where(like(visitStats.pagePath, `%${name}%`));

  beforeAll(async () => {
    fixture = await createTestDatabase();
    await migrateTestDatabase(fixture);
    await deleteFixtures();
  }, 30_000);

  afterAll(async () => {
    if (!fixture) return;
    try {
      await deleteFixtures();
    } finally {
      await fixture.connection.end();
    }
  });

  it("목록에서 뺀 폴더의 글이 가장 많이 읽혔어도 순위와 전체 수에서 빠지고, 정한 개수가 채워진다", async () => {
    const repo = new VisitRepository(fixture!.db);
    const before = await repo.getPopularPostPathsTotal();
    await fixture!.db.insert(visitStats).values([
      { pagePath: `resume/${name}.md`, visitCount: top + 3 },
      { pagePath: `Resume/${name}-old.md`, visitCount: top + 2 },
      { pagePath: `java/${name}-1.md`, visitCount: top + 1 },
      { pagePath: `java/${name}-2.md`, visitCount: top },
    ]);

    const rows = await repo.getPopularPostPathsOffset({ limit: 2, offset: 0 });

    expect(rows.map(({ path }) => path)).toEqual([`java/${name}-1.md`, `java/${name}-2.md`]);
    expect(await repo.getPopularPostPathsTotal()).toBe(before + 2);
  });
});

describe("VisitRepository 의 방문 날짜", () => {
  const dialect = new MySqlDialect();

  /** 조회 조건에 들어간 값과 저장한 값을 모은다. */
  function makeVisitDb() {
    const whereParams: unknown[][] = [];
    const inserted: Record<string, unknown>[] = [];
    const db = {
      select: () => ({
        from: () => ({
          where: (condition: SQL) => {
            whereParams.push(dialect.sqlToQuery(condition).params);
            return Object.assign(Promise.resolve([{ count: 3 }]), {
              limit: () => Promise.resolve([]),
            });
          },
        }),
      }),
      insert: () => ({
        values: (row: Record<string, unknown>) => {
          inserted.push(row);
          return Object.assign(Promise.resolve(), {
            onDuplicateKeyUpdate: () => Promise.resolve(),
          });
        },
      }),
    };
    return { repo: new VisitRepository(db as unknown as DbInstance), whereParams, inserted };
  }

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it.each([
    { korean: "1월 4일 23시 59분 59초", now: "2026-01-04T14:59:59Z", expected: "2026-01-04" },
    { korean: "1월 5일 0시", now: "2026-01-04T15:00:00Z", expected: "2026-01-05" },
    { korean: "1월 5일 8시 59분 59초", now: "2026-01-04T23:59:59Z", expected: "2026-01-05" },
    { korean: "1월 5일 9시", now: "2026-01-05T00:00:00Z", expected: "2026-01-05" },
    { korean: "새해 첫날 0시", now: "2025-12-31T15:00:00Z", expected: "2026-01-01" },
  ])("한국 시간 $korean 의 방문을 $expected 로 저장하고 센다", async ({ now, expected }) => {
    vi.setSystemTime(new Date(now));
    const { repo, whereParams, inserted } = makeVisitDb();

    expect(await repo.recordVisit("a.md", "hash")).toBe(true);
    expect(whereParams).toEqual([["a.md", "hash", expected]]);
    expect(inserted[0]).toEqual({ pagePath: "a.md", ipHash: "hash", visitedDate: expected });

    expect(await repo.getTodayVisitorCount()).toBe(3);
    expect(whereParams[1]).toEqual([expected]);
  });
});

describe("VisitRepository 의 동시 방문", () => {
  /** 조회와 저장이 한 박자 늦게 끝나는 DB. 조회 조건은 보지 않는다. */
  function makeSlowDb({ failFirstInsert = false } = {}) {
    let logs = 0;
    let shouldFail = failFirstInsert;
    const count = vi.fn();
    const db = {
      select: () => ({
        from: () => ({
          where: () => ({ limit: async () => (logs > 0 ? [{ id: 1 }] : []) }),
        }),
      }),
      insert: (table: unknown) => ({
        values: () => {
          if (table !== visitLogs) return { onDuplicateKeyUpdate: async () => count() };
          if (shouldFail) {
            shouldFail = false;
            return Promise.reject(new Error("DB 연결 끊김"));
          }
          return Promise.resolve().then(() => logs++);
        },
      }),
    };
    return { db: db as unknown as DbInstance, count };
  }

  it("같은 방문이 동시에 다섯 번 와도 한 번만 센다", async () => {
    const { db, count } = makeSlowDb();
    const results = await Promise.all(
      ["Java/a.md", "java/a.md", "Java/a.md", "Java/a.md", "Java/a.md"].map((path) =>
        new VisitRepository(db).recordVisit(path, "same-ip"),
      ),
    );
    expect(results).toEqual([true, false, false, false, false]);
    expect(count).toHaveBeenCalledOnce();
  });

  it("방문 기록이 실패한 뒤 다시 온 방문은 센다", async () => {
    const { db, count } = makeSlowDb({ failFirstInsert: true });
    const repo = new VisitRepository(db);
    expect(await repo.recordVisit("a.md", "ip")).toBe(false);
    expect(await repo.recordVisit("a.md", "ip")).toBe(true);
    expect(count).toHaveBeenCalledOnce();
  });
});

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("VisitRepository MySQL 동시 방문", () => {
  const pagePath = "test-fixtures/visit-concurrent.md";
  let fixture: Awaited<ReturnType<typeof createTestDatabase>> | undefined;

  const deleteFixtures = async () => {
    await fixture!.db.delete(visitLogs).where(eq(visitLogs.pagePath, pagePath));
    await fixture!.db.delete(visitStats).where(eq(visitStats.pagePath, pagePath));
  };

  beforeAll(async () => {
    fixture = await createTestDatabase();
    await migrateTestDatabase(fixture);
    await deleteFixtures();
  }, 30_000);

  afterAll(async () => {
    if (!fixture) return;
    try {
      await deleteFixtures();
    } finally {
      await fixture.connection.end();
    }
  });

  it("같은 방문은 동시에 와도 한 번만 세고, 다른 사람의 방문은 따로 센다", async () => {
    const visit = (ipHash: string) => new VisitRepository(fixture!.db).recordVisit(pagePath, ipHash);

    await Promise.all([...Array.from({ length: 5 }, () => visit("ip-1")), visit("ip-2")]);
    await visit("ip-1");

    expect(await new VisitRepository(fixture!.db).getVisitCount(pagePath)).toBe(2);
    expect(await fixture!.db.select().from(visitLogs).where(eq(visitLogs.pagePath, pagePath))).toHaveLength(2);
  });
});
