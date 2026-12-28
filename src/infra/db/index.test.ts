import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import mysql, { type Pool, type RowDataPacket } from "mysql2/promise";
import { posts } from "./schema";
import { createTestDatabase, getTestDatabaseUrl, migrateTestDatabase } from "./test-utils";

vi.mock("@/env", () => ({
  env: {
    get DATABASE_URL() {
      return getTestDatabaseUrl() ?? undefined;
    },
  },
}));

describe.skipIf(!getTestDatabaseUrl())("런타임 MySQL UTC 저장 계약", () => {
  const postPath = "test-fixtures/runtime-utc.md";
  let observer: Awaited<ReturnType<typeof createTestDatabase>> | undefined;
  let pool: Pool | undefined;

  beforeAll(async () => {
    vi.stubEnv("TZ", "Asia/Seoul");
    observer = await createTestDatabase();
    await migrateTestDatabase(observer);
    await observer.db.delete(posts).where(eq(posts.path, postPath));
    const createPool = mysql.createPool.bind(mysql);
    vi.spyOn(mysql, "createPool").mockImplementation((options) => {
      pool = createPool(options);
      return pool;
    });
  }, 30_000);

  afterAll(async () => {
    try {
      if (observer) await observer.db.delete(posts).where(eq(posts.path, postPath));
    } finally {
      await pool?.end();
      await observer?.connection.end();
      vi.restoreAllMocks();
      vi.unstubAllEnvs();
    }
  });

  it("프로세스가 한국 시간대여도 글의 시각은 실제 UTC 문자열로 저장한다", async () => {
    const { getDb } = await import("./index");
    const createdAt = new Date("2026-08-01T00:01:02.000Z");
    const updatedAt = new Date("2026-08-08T00:01:02.000Z");
    expect(createdAt.getTimezoneOffset()).toBe(-540);
    await getDb().insert(posts).values({
      path: postPath,
      title: "UTC fixture",
      slug: postPath,
      category: "fixture",
      createdAt,
      updatedAt,
    });
    if (!observer) throw new Error("격리 MySQL 관찰 연결이 필요합니다.");
    // CAST 결과는 문자열이다. mysql2의 Date 역변환으로 왕복 오차를 숨기지 않는다.
    const [rows] = await observer.connection.query<RowDataPacket[]>(
      "SELECT CAST(created_at AS CHAR) AS createdAt, CAST(updated_at AS CHAR) AS updatedAt FROM posts WHERE path = ?",
      [postPath],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      createdAt: "2026-08-01 00:01:02",
      updatedAt: "2026-08-08 00:01:02",
    });
  });
});
