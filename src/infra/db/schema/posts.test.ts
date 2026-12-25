import { readFile } from "node:fs/promises";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import type { RowDataPacket } from "mysql2";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PostRepository } from "../repositories/PostRepository";
import { createTestDatabase, migrateTestDatabase } from "../test-utils";
import { posts } from "./posts";

const warn = vi.hoisted(() => vi.fn());
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ warn, info: vi.fn(), error: vi.fn() }) } }));

const TEXT_MAX_BYTES = 65_535;

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("posts 본문 컬럼과 검색 인덱스", () => {
  let fixture: Awaited<ReturnType<typeof createTestDatabase>> | undefined;
  const existingPath = "test-fixtures/posts-existing.md";
  const longPath = "test-fixtures/posts-long.md";
  const existing = {
    path: existingPath, title: "쀍검증 트랜잭션 정리", slug: "posts-existing", category: "fixture",
    content: `쀍검증 분산락과 java api, N+1 문제를 다룬다. 🚀\n${"가".repeat(21_000)}`,
    description: "쀍검증 요약",
  };

  const runMigrationFile = async (tag: string) => {
    const file = await readFile(path.resolve("drizzle", `${tag}.sql`), "utf8");
    for (const statement of file.split("--> statement-breakpoint")) {
      await fixture!.connection.query(statement);
    }
  };
  const readRow = async (postPath: string) =>
    (await fixture!.connection.query<RowDataPacket[]>("SELECT * FROM posts WHERE path = ?", [postPath]))[0][0];

  beforeAll(async () => {
    fixture = await createTestDatabase();
    await migrateTestDatabase(fixture);
    // 앞선 실행이 인덱스를 지운 채 끊겼어도 다시 돌 수 있게 한다.
    await runMigrationFile("0014_posts_search_fulltext_index");
    await fixture.db.delete(posts).where(inArray(posts.path, [existingPath, longPath]));
  }, 30_000);

  beforeEach(() => warn.mockClear());

  afterAll(async () => {
    if (!fixture) return;
    try {
      await fixture.db.delete(posts).where(inArray(posts.path, [existingPath, longPath]));
    } finally {
      await fixture.connection.end();
    }
  });

  it("이전 구조에 저장된 글은 마이그레이션 뒤에도 그대로이고 다시 실행해도 실패하지 않는다", async () => {
    const { connection, db } = fixture!;
    await connection.query("ALTER TABLE posts DROP INDEX posts_search_ft_idx, MODIFY COLUMN content text");
    await db.insert(posts).values(existing);
    const before = await readRow(existingPath);

    for (let attempt = 0; attempt < 2; attempt++) {
      await runMigrationFile("0013_posts_content_mediumtext");
      await runMigrationFile("0014_posts_search_fulltext_index");
      expect(await readRow(existingPath)).toEqual(before);
    }

    const [indexColumns] = await connection.query<RowDataPacket[]>(
      "SELECT COLUMN_NAME AS name FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND INDEX_TYPE = 'FULLTEXT' ORDER BY SEQ_IN_INDEX",
    );
    expect(indexColumns.map((column) => column.name)).toEqual(["title", "content", "description"]);
  }, 30_000);

  it("64KB 를 넘는 글을 잘리지 않게 저장한다", async () => {
    const content = "긴 글 본문 🚀\n".repeat(10_000);
    expect(Buffer.byteLength(content)).toBeGreaterThan(TEXT_MAX_BYTES);
    await fixture!.db.insert(posts).values({ ...existing, path: longPath, title: "긴 글", description: null, content });
    const [stored] = await fixture!.db.select().from(posts).where(eq(posts.path, longPath));
    expect(stored.content === content).toBe(true);
  });

  it.each(["쀍검증", "쀍검증 트랜잭션", "쀍검증 분산", "쀍검증 java", "쀍검증 API"])(
    "LIKE 로 넘어가지 않고 검색 인덱스로 글을 찾는다: %s",
    async (query) => {
      const result = await new PostRepository(fixture!.db).searchPosts(query);
      expect(result.map((post) => post.path)).toEqual([existingPath]);
      expect(warn).not.toHaveBeenCalled();
    },
  );

  it.each(["쀍검증 N+1", "N+1 쀍검증", "쀍검증 락"])(
    "인덱스가 놓치는 기호나 한 글자가 든 검색어도 떨어진 낱말을 모두 찾는다: %s",
    async (query) => {
      const result = await new PostRepository(fixture!.db).searchPosts(query);
      expect(result.map((post) => post.path)).toEqual([existingPath]);
    },
  );

  it.each(["쀍_증", "쀍검증 %"])(
    "본문에 없는 퍼센트나 밑줄이 든 검색어로는 글을 찾지 않는다: %s",
    async (query) => {
      expect(await new PostRepository(fixture!.db).searchPosts(query)).toEqual([]);
    },
  );
});
