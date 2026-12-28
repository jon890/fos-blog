import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { comments, folders, posts } from "../schema";
import { createTestDatabase, getTestDatabaseUrl, migrateTestDatabase } from "../test-utils";
import type { DbInstance } from "./BaseRepository";
import { CommentRepository } from "./CommentRepository";
import { FolderRepository } from "./FolderRepository";
import { PostRepository } from "./PostRepository";

const CREATED_AT = new Date("2026-01-05T06:30:00.000Z");
const COMMITTED_AT = new Date("2025-12-01T00:00:00.000Z");

const newPost = {
  title: "글",
  path: "timestamps-test/post.md",
  slug: "timestamps-test/post.md",
  category: "timestamps-test",
};

describe("저장하는 시각을 앱이 정한다", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(CREATED_AT);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function makeDb() {
    const values = vi.fn().mockResolvedValue([{ insertId: 1 }]);
    const set = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) });
    const query = {
      from: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
    };
    const db = {
      insert: () => ({ values }),
      update: () => ({ set }),
      select: () => query,
    } as unknown as DbInstance;
    return { db, values, set };
  }

  it("댓글을 만들 때 작성 시각과 수정 시각을 넣는다", async () => {
    const { db, values } = makeDb();
    await new CommentRepository(db).createComment({
      postSlug: newPost.slug,
      nickname: "작성자",
      password: "test",
      content: "댓글",
    });
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ createdAt: CREATED_AT, updatedAt: CREATED_AT }));
  });

  it("커밋 날짜가 없는 새 글에는 현재 시각을 넣는다", async () => {
    const { db, values } = makeDb();
    await new PostRepository(db).create(newPost);
    expect(values).toHaveBeenCalledWith({ ...newPost, createdAt: CREATED_AT, updatedAt: CREATED_AT });
  });

  it("커밋 날짜가 있는 새 글은 그 날짜를 유지한다", async () => {
    const { db, values } = makeDb();
    const post = { ...newPost, createdAt: COMMITTED_AT, updatedAt: COMMITTED_AT };
    await new PostRepository(db).create(post);
    expect(values).toHaveBeenCalledWith(post);
  });

  it("글의 제목만 고치면 수정 시각에 현재 시각을 넣고, 받은 날짜가 있으면 유지한다", async () => {
    const { db, set } = makeDb();
    const repository = new PostRepository(db);
    await repository.update(1, { title: "새 제목" });
    expect(set).toHaveBeenLastCalledWith({ title: "새 제목", updatedAt: CREATED_AT });
    await repository.update(1, { updatedAt: COMMITTED_AT });
    expect(set).toHaveBeenLastCalledWith({ updatedAt: COMMITTED_AT });
  });

  it("폴더 README 를 처음 저장할 때 수정 시각을 넣는다", async () => {
    const { db, values } = makeDb();
    await new FolderRepository(db).upsert("timestamps-test", "내용", "sha");
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ updatedAt: CREATED_AT }));
  });
});

describe.skipIf(!getTestDatabaseUrl()).each(["+09:00", "+00:00"])(
  "MySQL 세션 시간대가 %s 일 때 저장한 시각을 그대로 읽는다",
  (timeZone) => {
    let fixture: Awaited<ReturnType<typeof createTestDatabase>>;

    async function cleanUp() {
      await fixture.db.delete(comments).where(eq(comments.postSlug, newPost.slug));
      await fixture.db.delete(posts).where(eq(posts.path, newPost.path));
      await fixture.db.delete(folders).where(eq(folders.path, "timestamps-test"));
    }

    beforeAll(async () => {
      fixture = await createTestDatabase();
      await migrateTestDatabase(fixture);
      await fixture.connection.query("SET time_zone = ?", [timeZone]);
      await cleanUp();
    }, 30_000);

    afterAll(async () => {
      if (!fixture) return;
      try {
        await cleanUp();
      } finally {
        await fixture.connection.end();
      }
    });

    // timestamp 는 초 단위로 반올림된다. 시간대가 어긋나면 9시간 차이가 난다.
    function expectNow(value: Date | null | undefined) {
      expect(Math.abs((value?.getTime() ?? 0) - Date.now()) / 1000).toBeLessThan(600);
    }

    it("댓글을 만들고 고친 시각을 같은 시각으로 읽는다", async () => {
      const repository = new CommentRepository(fixture.db);
      const created = await repository.createComment({
        postSlug: newPost.slug,
        nickname: "작성자",
        password: "test",
        content: "댓글",
      });
      expectNow(created.createdAt);
      expectNow(created.updatedAt);

      await fixture.db.update(comments).set({ updatedAt: COMMITTED_AT }).where(eq(comments.id, created.id));
      const edited = await repository.updateComment(created.id, "test", "고친 댓글");
      expect(edited?.createdAt).toEqual(created.createdAt);
      expectNow(edited?.updatedAt);
    }, 30_000); // bcrypt 해시를 두 번 계산해 바쁜 컴퓨터에서는 기본 제한을 넘는다.

    it("커밋 날짜 없이 만든 글과 제목만 고친 글의 시각을 같은 시각으로 읽는다", async () => {
      const repository = new PostRepository(fixture.db);
      const read = async () => {
        const [row] = await fixture.db.select().from(posts).where(eq(posts.path, newPost.path));
        return row;
      };

      await repository.create(newPost);
      const created = await read();
      expectNow(created.createdAt);
      expectNow(created.updatedAt);

      await repository.update(created.id, { updatedAt: COMMITTED_AT });
      expect((await read()).updatedAt).toEqual(COMMITTED_AT);
      await repository.update(created.id, { title: "새 제목" });
      const edited = await read();
      expect(edited.createdAt).toEqual(created.createdAt);
      expectNow(edited.updatedAt);
    });

    it("처음 저장한 폴더 README 의 수정 시각을 같은 시각으로 읽는다", async () => {
      const repository = new FolderRepository(fixture.db);
      await repository.upsert("timestamps-test", "내용", "sha");
      expectNow((await repository.getReadmeMentionSource("timestamps-test"))?.updatedAt);
    });
  },
);
