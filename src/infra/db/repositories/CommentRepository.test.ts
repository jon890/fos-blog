import bcrypt from "bcryptjs";
import { describe, expect, it, vi } from "vitest";
import type { DbInstance } from "./BaseRepository";
import { CommentRepository } from "./CommentRepository";

const CONTENT = `if (a < b && c > d) return "it's";`;

function makeDb(stored: unknown[] = []) {
  const values = vi.fn().mockResolvedValue([{ insertId: 1 }]);
  const set = vi.fn().mockReturnValue({ where: vi.fn().mockResolvedValue(undefined) });
  const query = {
    from: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    limit: vi.fn().mockResolvedValue(stored),
  };
  const db = {
    insert: () => ({ values }),
    update: () => ({ set }),
    select: () => query,
  } as unknown as DbInstance;
  return { db, values, set };
}

describe("댓글 내용의 저장", () => {
  it("꺾쇠, &, 따옴표가 든 댓글을 쓰면 입력한 글자 그대로 저장한다", async () => {
    const { db, values } = makeDb();

    await new CommentRepository(db).createComment({
      postSlug: "java/post.md",
      nickname: "작성자",
      password: "test",
      content: CONTENT,
    });

    expect(values).toHaveBeenCalledWith(expect.objectContaining({ content: CONTENT }));
  });

  it("꺾쇠, &, 따옴표가 든 댓글을 고쳐 저장해도 글자가 늘거나 바뀌지 않는다", async () => {
    const { db, set } = makeDb([{ id: 1, password: await bcrypt.hash("test", 4), content: CONTENT }]);

    await new CommentRepository(db).updateComment(1, "test", CONTENT);

    expect(set).toHaveBeenCalledWith(expect.objectContaining({ content: CONTENT }));
  });
});
