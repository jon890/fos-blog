import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const getAllPostsForList = vi.hoisted(() => vi.fn());

vi.mock("@/infra/db/repositories", () => ({ getRepositories: () => ({ post: { getAllPostsForList } }) }));

import CategoriesPage from "./page";

const row = (path: string) => ({
  path,
  title: path,
  category: path.split("/")[0],
  categories: [path.split("/")[0]],
  createdAt: new Date("2026-12-01T00:00:00Z"),
});

describe("주제 목록 화면", () => {
  beforeEach(() => {
    getAllPostsForList.mockReset();
  });

  it("표에 없는 폴더를 그 밖의 글 자리에 모아 각 화면으로 잇는다", async () => {
    getAllPostsForList.mockResolvedValue([row("java/gc.md"), row("network/tcp.md")]);
    const html = renderToStaticMarkup(await CategoriesPage());
    const etc = html.slice(html.indexOf('<section id="etc"'));

    expect(etc).toContain('href="/category/network"');
    expect(etc).not.toContain('href="/category/java"');
    expect(html).toContain('href="/category/java"');
  });

  it("조회가 실패하면 글이 없다고 하지 않고 오류를 던진다", async () => {
    getAllPostsForList.mockRejectedValue(new Error("db down"));
    await expect(CategoriesPage()).rejects.toThrow("db down");
  });
});
