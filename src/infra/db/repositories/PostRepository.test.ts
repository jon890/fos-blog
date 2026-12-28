import { eq, like } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { comments, posts, visitLogs, visitStats } from "../schema";
import { createTestDatabase, migrateTestDatabase } from "../test-utils";
import { PostRepository, tagIntersectionSize } from "./PostRepository";
import type { DbInstance } from "./BaseRepository";

function makeDb(rows: unknown[] = []) {
  return {
    select: vi.fn().mockReturnThis(),
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue(rows),
  };
}

function makeRepo(rows: unknown[] = []) {
  const db = makeDb(rows);
  return { repo: new PostRepository(db as unknown as DbInstance), db };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function flattenSqlTokens(value: unknown): string[] {
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return [String(value)];
  }

  if (Array.isArray(value)) {
    return value.flatMap(flattenSqlTokens);
  }

  if (!isRecord(value)) {
    return [];
  }

  if (Array.isArray(value.queryChunks)) {
    return flattenSqlTokens(value.queryChunks);
  }

  if (Array.isArray(value.value)) {
    return flattenSqlTokens(value.value);
  }

  if (typeof value.name === "string") {
    return [value.name];
  }

  return [];
}

const now = new Date("2024-01-10T00:00:00Z");
const earlier = new Date("2024-01-09T00:00:00Z");

const baseRow = {
  title: "Post A",
  path: "cat/post-a.md",
  slug: "post-a",
  category: "cat",
  subcategory: null,
  folders: ["cat"],
  description: "desc",
  thumbnailUrl: "https://raw.githubusercontent.com/jon890/fos-study/main/cat/a.png",
  updatedAt: now,
  id: 42,
};

describe("PostRepository.getRecentPostsCursor", () => {
  beforeEach(() => vi.clearAllMocks());

  it("cursor 없을 때 상위 rows 반환", async () => {
    const { repo } = makeRepo([baseRow]);
    const result = await repo.getRecentPostsCursor({ limit: 10 });
    expect(result).toHaveLength(1);
    expect(result[0].path).toBe("cat/post-a.md");
  });

  it("cursor 있을 때 호출 성공 (WHERE 조건 포함)", async () => {
    const { repo, db } = makeRepo([]);
    await repo.getRecentPostsCursor({
      limit: 10,
      cursor: { updatedAt: earlier, id: 10 },
    });
    expect(db.where).toHaveBeenCalled();
  });

  it("is_active 필터 - isActive=false 행 제외 (where 호출 확인)", async () => {
    const { repo, db } = makeRepo([]);
    await repo.getRecentPostsCursor({ limit: 10 });
    expect(db.where).toHaveBeenCalled();
  });

  it("반환 객체에 updatedAt(Date)과 id(number) 필드 존재", async () => {
    const { repo } = makeRepo([baseRow]);
    const result = await repo.getRecentPostsCursor({ limit: 10 });
    expect(result[0].updatedAt).toBeInstanceOf(Date);
    expect(typeof result[0].id).toBe("number");
  });

  it("최신 글 카드 조회에 thumbnailUrl을 포함한다", async () => {
    const { repo, db } = makeRepo([baseRow]);
    const result = await repo.getRecentPostsCursor({ limit: 10 });
    const selectedFields = Object.keys(db.select.mock.calls[0]?.[0] ?? {});

    expect(selectedFields).toContain("thumbnailUrl");
    expect(result[0].thumbnailUrl).toBe(baseRow.thumbnailUrl);
  });

  it("folders null → 빈 배열로 치환", async () => {
    const row = { ...baseRow, folders: null };
    const { repo } = makeRepo([row]);
    const result = await repo.getRecentPostsCursor({ limit: 10 });
    expect(result[0].folders).toEqual([]);
  });
});

describe("PostRepository.getCrossCategoryPosts", () => {
  it("카테고리를 대소문자 없이 조회하고 해당 폴더 아래 실제 글은 제외한다", async () => {
    const rows = [
      {
        title: "Cross Post",
        path: "database/opensearch/rag-search-quality.md",
        slug: "database/opensearch/rag-search-quality.md",
        category: "database",
        subcategory: "opensearch",
        folders: ["opensearch"],
        description: "desc",
        categories: ["database", "AI/RAG"],
      },
    ];
    const db = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue(rows),
    };
    const repo = new PostRepository(db as unknown as DbInstance);

    const result = await repo.getCrossCategoryPosts("ai/rag");

    expect(db.where).toHaveBeenCalledOnce();
    const whereCondition = db.where.mock.calls[0]?.[0];
    const sqlCondition = flattenSqlTokens(whereCondition).join(" ");
    expect(sqlCondition).toContain("JSON_CONTAINS(");
    expect(sqlCondition).toContain("LOWER(");
    expect(sqlCondition).toContain("CAST(");
    expect(sqlCondition).toContain("categories");
    expect(sqlCondition).toContain("ai/rag");
    expect(sqlCondition).toContain("path");
    expect(sqlCondition).toContain("NOT LIKE");
    expect(sqlCondition).toContain("ai/rag/%");
    expect(sqlCondition).toContain("ESCAPE '\\\\'");
    expect(result).toEqual([{ ...rows[0], folders: ["opensearch"] }]);
  });

  it("대문자 요청도 소문자로 정규화해 같은 카테고리를 조회한다", async () => {
    const db = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue([]),
    };
    const repo = new PostRepository(db as unknown as DbInstance);

    await repo.getCrossCategoryPosts("AI");

    const whereCondition = db.where.mock.calls[0]?.[0];
    const sqlCondition = flattenSqlTokens(whereCondition).join(" ");
    expect(sqlCondition).toContain("JSON_QUOTE( ai )");
    expect(sqlCondition).toContain("ai/%");
    expect(sqlCondition).not.toContain("AI/%");
  });

  it("folderPath prefix 제외 조건의 LIKE 특수문자를 escape한다", async () => {
    const db = {
      select: vi.fn().mockReturnThis(),
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockResolvedValue([]),
    };
    const repo = new PostRepository(db as unknown as DbInstance);

    await repo.getCrossCategoryPosts("AI/R%_\\");

    const whereCondition = db.where.mock.calls[0]?.[0];
    const sqlCondition = flattenSqlTokens(whereCondition).join(" ");
    expect(sqlCondition).toContain("ai/r\\%\\_\\\\/%");
    expect(sqlCondition).toContain("ESCAPE '\\\\'");
  });
});

describe("PostRepository.getAllSeries", () => {
  beforeEach(() => vi.clearAllMocks());

  const aggDate = new Date("2024-02-01T00:00:00Z");
  const aggDateOlder = new Date("2024-01-01T00:00:00Z");

  function buildAggChain(rows: unknown[]) {
    const chain: Record<string, unknown> = {};
    chain.from = vi.fn().mockReturnValue(chain);
    chain.where = vi.fn().mockReturnValue(chain);
    chain.groupBy = vi.fn().mockReturnValue(chain);
    chain.orderBy = vi.fn().mockReturnValue(chain);
    chain.limit = vi.fn().mockResolvedValue(rows);
    chain.then = (
      onfulfilled: (v: unknown) => unknown,
      onrejected?: (e: unknown) => unknown,
    ) => Promise.resolve(rows).then(onfulfilled, onrejected);
    return chain;
  }

  function buildFirstPostChain(rows: unknown[]) {
    const chain: Record<string, unknown> = {};
    chain.from = vi.fn().mockReturnValue(chain);
    chain.where = vi.fn().mockResolvedValue(rows);
    return chain;
  }

  function makeRepoForSeries(aggregates: unknown[], firstPosts: unknown[]) {
    const aggChain = buildAggChain(aggregates);
    const fpChain = buildFirstPostChain(firstPosts);
    let callCount = 0;
    const db = {
      select: vi.fn().mockImplementation(() => {
        callCount++;
        return callCount === 1 ? aggChain : fpChain;
      }),
    };
    return { repo: new PostRepository(db as unknown as DbInstance), aggChain };
  }

  it("집계 결과 없으면 빈 배열 반환", async () => {
    const { repo } = makeRepoForSeries([], []);
    const result = await repo.getAllSeries();
    expect(result).toEqual([]);
  });

  it("시리즈별 postCount + latestUpdatedAt + firstPost 반환", async () => {
    const aggregates = [
      { series: "A", postCount: "3", latestUpdatedAt: aggDate, minSeriesOrder: 1 },
    ];
    const firstPosts = [
      {
        title: "First A",
        description: "desc A",
        category: "cat",
        slug: "first-a",
        path: "cat/first-a.md",
        series: "A",
        seriesOrder: 1,
      },
    ];
    const { repo } = makeRepoForSeries(aggregates, firstPosts);
    const result = await repo.getAllSeries();
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe("A");
    expect(result[0].postCount).toBe(3);
    expect(result[0].latestUpdatedAt).toBe(aggDate);
    expect(result[0].firstPost.path).toBe("cat/first-a.md");
  });

  it("집계 정렬(latestUpdatedAt DESC) 순서 유지", async () => {
    const aggregates = [
      { series: "B", postCount: "2", latestUpdatedAt: aggDate, minSeriesOrder: 1 },
      { series: "A", postCount: "3", latestUpdatedAt: aggDateOlder, minSeriesOrder: 1 },
    ];
    const firstPosts = [
      {
        title: "First A",
        description: null,
        category: "cat",
        slug: "first-a",
        path: "cat/first-a.md",
        series: "A",
        seriesOrder: 1,
      },
      {
        title: "First B",
        description: null,
        category: "cat",
        slug: "first-b",
        path: "cat/first-b.md",
        series: "B",
        seriesOrder: 1,
      },
    ];
    const { repo } = makeRepoForSeries(aggregates, firstPosts);
    const result = await repo.getAllSeries();
    expect(result[0].name).toBe("B");
    expect(result[1].name).toBe("A");
  });

  it("limit 지정 시 aggChain.limit 호출", async () => {
    const aggregates = [
      { series: "A", postCount: "1", latestUpdatedAt: aggDate, minSeriesOrder: 1 },
    ];
    const firstPosts = [
      {
        title: "T",
        description: null,
        category: "cat",
        slug: "s",
        path: "cat/s.md",
        series: "A",
        seriesOrder: 1,
      },
    ];
    const { repo, aggChain } = makeRepoForSeries(aggregates, firstPosts);
    await repo.getAllSeries(1);
    expect(aggChain.limit).toHaveBeenCalledWith(1);
  });
});

describe("tagIntersectionSize", () => {
  it("양쪽 빈 배열 → 0", () => {
    expect(tagIntersectionSize([], [])).toBe(0);
  });

  it("한쪽만 빈 배열 → 0", () => {
    expect(tagIntersectionSize(["a"], [])).toBe(0);
    expect(tagIntersectionSize([], ["a"])).toBe(0);
  });

  it("교집합 0 → 0", () => {
    expect(tagIntersectionSize(["a", "b"], ["c", "d"])).toBe(0);
  });

  it("교집합 1", () => {
    expect(tagIntersectionSize(["a", "b"], ["b", "c"])).toBe(1);
  });

  it("교집합 n (전체 일치)", () => {
    expect(tagIntersectionSize(["a", "b", "c"], ["a", "b", "c"])).toBe(3);
  });

  it("대소문자 정규화 (대소문자 다른 같은 태그 → 교집합 1)", () => {
    expect(tagIntersectionSize(["React"], ["react"])).toBe(1);
    expect(tagIntersectionSize(["TypeScript", "Next.js"], ["typescript", "NEXT.JS"])).toBe(2);
  });

  it("b 안의 중복은 a 와 매칭될 때마다 카운트 (현재 구현 동작 명세)", () => {
    expect(tagIntersectionSize(["a"], ["a", "a"])).toBe(2);
  });
});

describe("PostRepository.getAllPostsForSitemap", () => {
  it("활성 글의 날짜와 함께 색인 여부와 카테고리를 판정할 원문과 categories 를 읽는다", async () => {
    const where = vi.fn().mockResolvedValue([]);
    const select = vi.fn((_fields: Record<string, unknown>) => ({ from: () => ({ where }) }));

    await new PostRepository({ select } as unknown as DbInstance).getAllPostsForSitemap();

    expect(Object.keys(select.mock.calls[0][0]).sort()).toEqual([
      "categories",
      "content",
      "path",
      "updatedAt",
    ]);
    expect(flattenSqlTokens(where.mock.calls[0][0])).toContain("is_active");
  });
});

describe("PostRepository.getContentsByPaths", () => {
  it("활성 글의 원문만 읽고, 경로가 없으면 조회하지 않는다", async () => {
    const where = vi.fn().mockResolvedValue([{ content: "본문" }, { content: null }]);
    const select = vi.fn((_fields: Record<string, unknown>) => ({ from: () => ({ where }) }));
    const repo = new PostRepository({ select } as unknown as DbInstance);

    await expect(repo.getContentsByPaths([])).resolves.toEqual([]);
    expect(select).not.toHaveBeenCalled();
    await expect(repo.getContentsByPaths(["a.md", "b.md"])).resolves.toEqual(["본문", null]);
    expect(flattenSqlTokens(where.mock.calls[0][0])).toEqual(expect.arrayContaining(["path", "is_active"]));
  });
});

describe("PostRepository.deactive", () => {
  it("이미 내려간 글을 다시 내렸다고 알리지 않도록 활성 글만 대상으로 한다", async () => {
    const where = vi.fn().mockResolvedValue([{ affectedRows: 0 }]);
    const db = { update: () => ({ set: () => ({ where }) }) };
    const repo = new PostRepository(db as unknown as DbInstance);

    await expect(repo.deactive("AI/gone.md")).resolves.toBe(false);
    expect(flattenSqlTokens(where.mock.calls[0][0])).toEqual(
      expect.arrayContaining(["path", "is_active"]),
    );
  });
});

describe("PostRepository 비활성화의 수정일", () => {
  it.each([
    ["경로로", (repo: PostRepository) => repo.deactive("AI/gone.md")],
    ["id 로", (repo: PostRepository) => repo.deactivateByIds([1])],
  ])("%s 글을 내릴 때 updated_at 이 내린 시각으로 바뀌지 않게 제 값을 넣는다", async (_name, deactivate) => {
    const set = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue([{ affectedRows: 1 }]) });
    const db = { update: () => ({ set }) };

    await deactivate(new PostRepository(db as unknown as DbInstance));

    const values = set.mock.calls[0][0];
    expect(values.isActive).toBe(false);
    expect(flattenSqlTokens(values.updatedAt).join("")).toBe("updated_at");
  });
});

describe("PostRepository.searchPosts", () => {
  beforeEach(() => vi.clearAllMocks());

  const usesFulltext = (db: ReturnType<typeof makeDb>, call = 0) =>
    flattenSqlTokens(db.where.mock.calls[call][0]).join("").includes("MATCH(title, content, description)");

  it.each(["캐시", "트랜잭션 격리", "java", "k8s"])("두 글자 이상 낱말은 검색 인덱스로 찾는다: %s", async (query) => {
    const { repo, db } = makeRepo([baseRow]);
    const result = await repo.searchPosts(query);
    expect(result.map((post) => post.path)).toEqual([baseRow.path]);
    expect(db.where).toHaveBeenCalledTimes(1);
    expect(usesFulltext(db)).toBe(true);
  });

  it.each(["락", "분산 락", "N+1", "C++", "I/O", "node.js", "@Transactional", "\"캐시\"", "🚀"])(
    "인덱스가 놓치는 한 글자 낱말과 기호는 처음부터 LIKE 로 찾는다: %s",
    async (query) => {
      const { repo, db } = makeRepo([baseRow]);
      await repo.searchPosts(query);
      expect(db.where).toHaveBeenCalledTimes(1);
      expect(usesFulltext(db)).toBe(false);
      const tokens = flattenSqlTokens(db.where.mock.calls[0][0]);
      for (const word of query.split(" ")) expect(tokens).toContain(`%${word}%`);
    },
  );

  it.each([
    ["100%", String.raw`%100\%%`],
    ["user_id", String.raw`%user\_id%`],
    ["%", String.raw`%\%%`],
    ["C:\\temp", String.raw`%C:\\temp%`],
  ])("퍼센트와 밑줄, 역슬래시는 아무 글자가 아니라 적은 그대로 찾는다: %s", async (query, pattern) => {
    const { repo, db } = makeRepo([baseRow]);
    await repo.searchPosts(query);
    expect(flattenSqlTokens(db.where.mock.calls[0][0])).toContain(pattern);
  });

  it("검색 인덱스가 없어 질의가 실패하면 LIKE 로 다시 찾는다", async () => {
    const { repo, db } = makeRepo([baseRow]);
    db.limit.mockRejectedValueOnce(new Error("Can't find FULLTEXT index matching the column list"));
    const result = await repo.searchPosts("캐시");
    expect(result.map((post) => post.path)).toEqual([baseRow.path]);
    expect([usesFulltext(db, 0), usesFulltext(db, 1)]).toEqual([true, false]);
  });
});

describe("PostRepository.searchPostPaths", () => {
  function makePathRepo(where: ReturnType<typeof vi.fn>) {
    const db = { select: vi.fn().mockReturnThis(), from: vi.fn().mockReturnThis(), where };
    return new PostRepository(db as unknown as DbInstance);
  }

  it("검색 창과 같은 조건으로 찾아 활성 글의 경로를 개수 제한 없이 돌려준다", async () => {
    const paths = Array.from({ length: 60 }, (_, index) => ({ path: `java/${index}.md` }));
    const where = vi.fn().mockResolvedValue(paths);

    expect(await makePathRepo(where).searchPostPaths("커넥션 풀장")).toHaveLength(60);
    const tokens = flattenSqlTokens(where.mock.calls[0][0]);
    expect(tokens).toContain("is_active");
    expect(tokens).toContain("+커넥션* +풀장*");
  });

  it("검색 인덱스 질의가 실패하면 LIKE 로 다시 찾는다", async () => {
    const where = vi
      .fn()
      .mockRejectedValueOnce(new Error("Can't find FULLTEXT index matching the column list"))
      .mockResolvedValueOnce([{ path: "java/a.md" }]);

    expect(await makePathRepo(where).searchPostPaths("커넥션")).toEqual(["java/a.md"]);
    expect(flattenSqlTokens(where.mock.calls[1][0])).toContain("%커넥션%");
  });

  it("빈 낱말이면 조회하지 않는다", async () => {
    const where = vi.fn();
    expect(await makePathRepo(where).searchPostPaths("  ")).toEqual([]);
    expect(where).not.toHaveBeenCalled();
  });
});

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("PostRepository.movePost MySQL", () => {
  const root = "test-fixtures-move";
  const oldPath = `${root}/old.md`;
  const newPath = `${root}/new.md`;
  const early = new Date("2026-03-01T01:02:03Z");
  const late = new Date("2026-04-01T01:02:03Z");
  let fixture: Awaited<ReturnType<typeof createTestDatabase>> | undefined;

  const deleteFixtures = async () => {
    const { db } = fixture!;
    await db.delete(posts).where(like(posts.path, `${root}%`));
    await db.delete(visitStats).where(like(visitStats.pagePath, `${root}%`));
    await db.delete(visitLogs).where(like(visitLogs.pagePath, `${root}%`));
    await db.delete(comments).where(like(comments.postSlug, `${root}%`));
  };
  const makePost = (path: string) => ({ title: "글", path, slug: path, category: "fixture" });
  const move = async () => {
    const repo = new PostRepository(fixture!.db);
    const existingId = (await repo.getPostId(newPath)) ?? undefined;
    return repo.movePost(oldPath, makePost(newPath), existingId);
  };
  const readStats = () =>
    fixture!.db
      .select({
        pagePath: visitStats.pagePath,
        visitCount: visitStats.visitCount,
        updatedAt: visitStats.updatedAt,
      })
      .from(visitStats)
      .where(like(visitStats.pagePath, `${root}%`));

  beforeAll(async () => {
    fixture = await createTestDatabase();
    await migrateTestDatabase(fixture);
  }, 30_000);
  beforeEach(deleteFixtures);
  afterAll(async () => {
    if (!fixture) return;
    try {
      await deleteFixtures();
    } finally {
      await fixture.connection.end();
    }
  });

  it("옛 글을 내리고 새 글을 저장하며, 옛 글이 이미 내려가 있으면 내렸다고 알리지 않는다", async () => {
    const repo = new PostRepository(fixture!.db);
    await repo.create(makePost(oldPath));

    expect(await move()).toBe(true);
    expect(await move()).toBe(false);

    expect((await repo.getSyncState(oldPath))?.isActive).toBe(false);
    expect((await repo.getSyncState(newPath))?.isActive).toBe(true);
  });

  it("새 경로에 조회수가 없으면 조회수와 마지막 방문 시각을 그대로 옮긴다", async () => {
    await fixture!.db
      .insert(visitStats)
      .values({ pagePath: oldPath, visitCount: 30, updatedAt: early });

    await move();

    expect(await readStats()).toEqual([{ pagePath: newPath, visitCount: 30, updatedAt: early }]);
  });

  it.each([
    ["옛 경로", late, early],
    ["새 경로", early, late],
  ])(
    "두 경로에 조회수가 있으면 더하고 %s의 늦은 방문 시각을 남기며, 다시 불러도 두 번 더하지 않는다",
    async (_name, oldVisitedAt, newVisitedAt) => {
      await fixture!.db.insert(visitStats).values([
        { pagePath: oldPath, visitCount: 30, updatedAt: oldVisitedAt },
        { pagePath: newPath, visitCount: 5, updatedAt: newVisitedAt },
      ]);

      await move();
      await move();

      expect(await readStats()).toEqual([{ pagePath: newPath, visitCount: 35, updatedAt: late }]);
    },
  );

  it("방문 기록과 댓글의 경로를 바꾸고 댓글을 고친 시각은 지킨다", async () => {
    const { db } = fixture!;
    await db
      .insert(visitLogs)
      .values({ pagePath: oldPath, ipHash: "ip", visitedDate: "2026-03-01" });
    await db.insert(comments).values({
      postSlug: oldPath,
      nickname: "작성자",
      password: "hash",
      content: "댓글",
      createdAt: early,
      updatedAt: early,
    });

    await move();

    expect(await db.select().from(visitLogs).where(eq(visitLogs.pagePath, newPath))).toHaveLength(1);
    expect(await db.select().from(comments).where(eq(comments.postSlug, newPath))).toMatchObject([
      { content: "댓글", createdAt: early, updatedAt: early },
    ]);
  });

  it("새 글을 저장하다 실패하면 옛 글과 조회수, 방문 기록, 댓글이 모두 그대로다", async () => {
    const { db } = fixture!;
    const repo = new PostRepository(db);
    await repo.create(makePost(oldPath));
    // 새 경로에 행이 있는데 알려 주지 않으면 경로가 겹쳐 마지막 저장이 실패한다.
    await repo.create(makePost(newPath));
    await db.insert(visitStats).values({ pagePath: oldPath, visitCount: 30, updatedAt: early });
    await db.insert(visitLogs).values({ pagePath: oldPath, ipHash: "ip", visitedDate: "2026-03-01" });
    await db
      .insert(comments)
      .values({ postSlug: oldPath, nickname: "작성자", password: "hash", content: "댓글" });

    await expect(repo.movePost(oldPath, makePost(newPath))).rejects.toThrow();

    expect((await repo.getSyncState(oldPath))?.isActive).toBe(true);
    expect(await readStats()).toEqual([{ pagePath: oldPath, visitCount: 30, updatedAt: early }]);
    expect(await db.select().from(visitLogs).where(eq(visitLogs.pagePath, oldPath))).toHaveLength(1);
    expect(await db.select().from(comments).where(eq(comments.postSlug, oldPath))).toHaveLength(1);
  });
});
