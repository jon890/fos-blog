import { eq, like, type SQL } from "drizzle-orm";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { comments, posts, visitLogs, visitStats } from "../schema";
import { createTestDatabase, migrateTestDatabase } from "../test-utils";
import { isUnlistedPath } from "../unlisted-posts";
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
    chain.then = (onfulfilled: (v: unknown) => unknown, onrejected?: (e: unknown) => unknown) =>
      Promise.resolve(rows).then(onfulfilled, onrejected);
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
    const aggregates = [{ series: "A", postCount: "3", latestUpdatedAt: aggDate, minSeriesOrder: 1 }];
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
    const aggregates = [{ series: "A", postCount: "1", latestUpdatedAt: aggDate, minSeriesOrder: 1 }];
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

describe("PostRepository 의 목록에서 뺀 폴더", () => {
  const listedCondition = "LOWER(SUBSTRING_INDEX(`posts`.`path`, '/', 1)) not in";

  /** 부른 조회의 조건을 SQL 로 모은다. */
  async function readConditions(run: (repo: PostRepository) => Promise<unknown>): Promise<string[]> {
    const conditions: string[] = [];
    const rows = [{ ...baseRow, count: "1", series: "연재", seriesOrder: 1, minSeriesOrder: 1 }];
    const query: Record<string, unknown> = {
      where: (condition: SQL) => {
        conditions.push(new MySqlDialect().sqlToQuery(condition).sql);
        return query;
      },
      then: (resolve: (value: unknown) => unknown) => Promise.resolve(rows).then(resolve),
    };
    for (const name of ["select", "from", "orderBy", "groupBy", "limit"]) query[name] = () => query;
    await run(new PostRepository(query as unknown as DbInstance));
    return conditions;
  }

  it.each<[string, (repo: PostRepository) => Promise<unknown>]>([
    ["첫 화면, 모든 글, 주제의 목록", (repo) => repo.getAllPostsForList()],
    ["이어 받는 최신 글의 첫 묶음", (repo) => repo.getRecentPostsCursor({ limit: 10 })],
    [
      "이어 받는 최신 글의 다음 묶음",
      (repo) => repo.getRecentPostsCursor({ limit: 10, cursor: { updatedAt: now, id: 1 } }),
    ],
    ["RSS", (repo) => repo.getRecentActive()],
    ["본문 없는 RSS", (repo) => repo.getRecentActiveLite()],
    ["태그 목록", (repo) => repo.getPostsByTag("java")],
    ["태그의 글 수", (repo) => repo.countPostsByTag("java")],
    ["시리즈 목록", (repo) => repo.getAllSeries()],
    ["시리즈의 글", (repo) => repo.getPostsBySeries("연재")],
    ["시리즈 수", (repo) => repo.countSeries()],
    ["다른 폴더에서 온 글", (repo) => repo.getCrossCategoryPosts("java")],
    ["주제별 글 수", (repo) => repo.getCategoryStats()],
    ["소개 화면의 글 수", (repo) => repo.getActivePostCount()],
    ["소개 화면의 폴더 수", (repo) => repo.getDistinctActiveCategoryCount()],
    ["소개 화면의 마지막으로 고친 날", (repo) => repo.getLastActiveUpdatedAt()],
  ])("%s 조회는 뺀 폴더를 조건에서 거른다", async (_name, run) => {
    const conditions = await readConditions(run);
    expect(conditions).not.toHaveLength(0);
    for (const condition of conditions) expect(condition).toContain(listedCondition);
  });

  it("관련 글 후보는 뺀 폴더를 조건에서 거르고, 지금 글은 뺀 폴더여도 찾는다", async () => {
    const [current, candidates] = await readConditions((repo) => repo.getRelatedPosts("resume/sample.md"));
    expect(current).not.toContain(listedCondition);
    expect(candidates).toContain(listedCondition);
  });

  it.each<[string, (repo: PostRepository) => Promise<unknown>]>([
    ["글 화면", (repo) => repo.getPost("resume/sample.md")],
    ["검색 창", (repo) => repo.searchPosts("커넥션")],
    ["동기화가 읽는 글 경로", (repo) => repo.getAllPostPaths()],
  ])("%s 조회는 뺀 폴더의 글도 그대로 찾는다", async (_name, run) => {
    for (const condition of await readConditions(run)) expect(condition).not.toContain(listedCondition);
  });

  it.each([
    ["보이는 글은 뺀 글을 거른 목록", "java/c.md", true],
    ["뺀 글은 뺀 글까지 든 목록", "resume/c.md", false],
  ])("%s에서 시리즈의 차례와 전체 수를 함께 센다", async (_name, path, filtered) => {
    const rows = [
      { ...baseRow, path: "java/a.md" },
      { ...baseRow, path },
    ];
    const { repo, db } = makeRepo();
    db.orderBy.mockResolvedValue(rows);

    const result = await repo.getSeriesNeighbors({ ...baseRow, path, series: "연재", seriesOrder: 3 });

    expect([result.prev?.path, result.order, result.total]).toEqual(["java/a.md", 2, 2]);
    const condition = new MySqlDialect().sqlToQuery(db.where.mock.calls[0][0]).sql;
    expect(condition.includes(listedCondition)).toBe(filtered);
  });

  it("첫 폴더의 이름이 같을 때만 대소문자 없이 뺀 글로 본다", () => {
    expect(["resume/a.md", "Resume/2026/a.md"].map(isUnlistedPath)).toEqual([true, true]);
    expect(["java/resume/a.md", "resume-tips/a.md"].map(isUnlistedPath)).toEqual([false, false]);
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

    expect(Object.keys(select.mock.calls[0][0]).sort()).toEqual(["categories", "content", "path", "updatedAt"]);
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
    expect(flattenSqlTokens(where.mock.calls[0][0])).toEqual(expect.arrayContaining(["path", "is_active"]));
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

  it.each(["락", "분산 락", "N+1", "C++", "I/O", "node.js", "@Transactional", '"캐시"', "🚀"])(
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
    await fixture!.db.insert(visitStats).values({ pagePath: oldPath, visitCount: 30, updatedAt: early });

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
    await db.insert(visitLogs).values({ pagePath: oldPath, ipHash: "ip", visitedDate: "2026-03-01" });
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
    await db.insert(comments).values({ postSlug: oldPath, nickname: "작성자", password: "hash", content: "댓글" });

    await expect(repo.movePost(oldPath, makePost(newPath))).rejects.toThrow();

    expect((await repo.getSyncState(oldPath))?.isActive).toBe(true);
    expect(await readStats()).toEqual([{ pagePath: oldPath, visitCount: 30, updatedAt: early }]);
    expect(await db.select().from(visitLogs).where(eq(visitLogs.pagePath, oldPath))).toHaveLength(1);
    expect(await db.select().from(comments).where(eq(comments.postSlug, oldPath))).toHaveLength(1);
  });
});

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("PostRepository 의 목록에서 뺀 폴더 MySQL", () => {
  const tag = "test-fixtures-unlisted";
  const series = "test-fixtures-unlisted";
  const shown = [`java/${tag}-1.md`, `java/resume/${tag}-2.md`];
  const hidden = [`resume/${tag}-3.md`, `Resume/${tag}-4.md`];
  // 다른 글보다 앞에 오도록 먼 날짜를 쓴다. 뺀 글이 가장 새 글이다.
  const dateOf = (index: number) => new Date(Date.UTC(2037, 0, index + 1));
  let fixture: Awaited<ReturnType<typeof createTestDatabase>> | undefined;
  let repo: PostRepository;

  const deleteFixtures = () => fixture!.db.delete(posts).where(like(posts.path, `%${tag}%`));
  const paths = (rows: { path: string }[]) => rows.map(({ path }) => path).filter((path) => path.includes(tag));

  beforeAll(async () => {
    fixture = await createTestDatabase();
    await migrateTestDatabase(fixture);
    repo = new PostRepository(fixture.db);
    await deleteFixtures();
  }, 30_000);
  beforeEach(async () => {
    await deleteFixtures();
  });
  afterAll(async () => {
    if (!fixture) return;
    try {
      await deleteFixtures();
    } finally {
      await fixture.connection.end();
    }
  });

  const createAll = async () => {
    for (const [index, path] of [...shown, ...hidden].entries()) {
      await repo.create({
        title: `글 ${index + 1}`,
        path,
        slug: path,
        category: path.split("/")[0],
        categories: [path.split("/")[0], tag],
        tags: [tag],
        series,
        seriesOrder: index + 1,
        content: "본문",
        createdAt: dateOf(index),
        updatedAt: dateOf(index),
      });
    }
  };

  it("뺀 글이 가장 새 글이어도 개수를 정한 목록이 보이는 글로 모두 채워진다", async () => {
    await createAll();
    const newestFirst = [...shown].reverse();

    expect(paths(await repo.getRecentPostsCursor({ limit: 2 }))).toEqual(newestFirst);
    expect(paths(await repo.getRecentActive({ limit: 2 }))).toEqual(newestFirst);
    expect(paths(await repo.getAllPostsForList())).toEqual(newestFirst);
  });

  it("태그, 시리즈, 다른 폴더에서 온 글의 목록과 글 수에 뺀 글이 들지 않는다", async () => {
    await createAll();

    expect(paths(await repo.getPostsByTag(tag))).toHaveLength(2);
    expect(await repo.countPostsByTag(tag)).toBe(2);
    expect(paths(await repo.getPostsBySeries(series))).toEqual(shown);
    expect((await repo.getAllSeries()).find(({ name }) => name === series)?.postCount).toBe(2);
    expect(paths(await repo.getCrossCategoryPosts(tag))).toHaveLength(2);
  });

  it("글 수와 주제별 글 수는 보이는 글만큼만 늘어난다", async () => {
    const before = await repo.getActivePostCount();
    await createAll();

    expect(await repo.getActivePostCount()).toBe(before + 2);
    expect(await repo.getActivePostCount()).toBe((await repo.getAllPostsForList()).length);
    expect((await repo.getCategoryStats()).map(({ category }) => category.toLowerCase())).not.toContain("resume");
  });

  it("뺀 글도 주소로 열면 본문과 시리즈의 차례가 그대로 나온다", async () => {
    await createAll();

    const opened = await repo.getPost(hidden[0]);
    expect(opened?.content).toBe("본문");
    const neighbors = await repo.getSeriesNeighbors(opened!.post);
    expect([neighbors.prev?.path, neighbors.next?.path]).toEqual([shown[1], hidden[1]]);
    expect([neighbors.order, neighbors.total]).toEqual([3, 4]);
  });

  it("시리즈의 가운데 글이 목록에서 빠지면 차례도 보이는 글 안에서 센다", async () => {
    await createAll();
    const { db } = fixture!;
    await db.update(posts).set({ seriesOrder: 9 }).where(eq(posts.path, shown[1]));

    const last = await repo.getPost(shown[1]);
    const neighbors = await repo.getSeriesNeighbors(last!.post);
    expect([neighbors.prev?.path, neighbors.next, neighbors.order, neighbors.total]).toEqual([shown[0], null, 2, 2]);
  });

  it("보이는 글에서는 시리즈의 다음 글과 관련 글로 뺀 글을 권하지 않는다", async () => {
    await createAll();

    const last = await repo.getPost(shown[1]);
    expect(await repo.getSeriesNeighbors(last!.post)).toMatchObject({ next: null, total: 2 });
    expect(paths(await repo.getRelatedPosts(shown[1]))).toEqual([shown[0]]);
    expect(await repo.getRelatedPosts(hidden[0])).toEqual([]);
  });
});
