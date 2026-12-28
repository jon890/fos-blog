import { describe, expect, it, vi } from "vitest";

vi.mock("./moved-posts.json", () => ({
  default: {
    "ai/docling.md": "AI/RAG/docling.md",
    "database/역정규화.md": "database/정규화와 역정규화.md",
    "java/되돌린 글.md": "java/되돌린 글.md",
  },
}));

import { findMovedPost, movedPostKey } from "./moved-posts";

describe("옮긴 글의 지금 경로 찾기", () => {
  it("대소문자가 다른 옛 경로도 같은 글로 찾는다", () => {
    expect(findMovedPost("AI/docling.md")).toBe("AI/RAG/docling.md");
    expect(findMovedPost("ai/Docling.md")).toBe("AI/RAG/docling.md");
  });

  it("자모가 풀린 한글 경로도 찾는다", () => {
    expect(findMovedPost("database/역정규화.md".normalize("NFD"))).toBe("database/정규화와 역정규화.md");
  });

  it.each(["AI/없는 글.md", "constructor", "__proto__", ""])("표에 없는 경로 %j 는 옮긴 글로 보지 않는다", (path) => {
    expect(findMovedPost(path)).toBeNull();
  });

  it("옮겼다가 되돌린 글은 자기 자신으로 보내지 않는다", () => {
    expect(findMovedPost("java/되돌린 글.md")).toBeNull();
  });
});

describe("저장된 이동 표", async () => {
  const { default: table } = await vi.importActual<{ default: Record<string, string> }>("./moved-posts.json");

  it("옛 경로는 찾을 때 쓰는 열쇠 모양으로 적혀 있다", () => {
    expect(Object.keys(table).filter((key) => key !== movedPostKey(key))).toEqual([]);
  });

  it("옮긴 뒤의 경로가 다시 옛 경로로 나오지 않아 이동이 돌거나 이어지지 않는다", () => {
    const chained = Object.entries(table).filter(([key, target]) => {
      const next = movedPostKey(target);
      return next !== key && Object.hasOwn(table, next);
    });
    expect(chained).toEqual([]);
  });
});
