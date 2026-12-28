import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const searchPostPaths = vi.hoisted(() => vi.fn());

vi.mock("@/infra/db/repositories", () => ({ getRepositories: () => ({ post: { searchPostPaths } }) }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ error: vi.fn() }) } }));

import { GET } from "./route";

const request = (query: string) =>
  new NextRequest(`https://example.com/api/search/paths?${new URLSearchParams({ q: query })}`);

describe("GET /api/search/paths", () => {
  beforeEach(() => {
    searchPostPaths.mockReset();
  });

  it("맞는 글의 경로를 모두 돌려준다", async () => {
    const paths = Array.from({ length: 30 }, (_, index) => `java/${index}.md`);
    searchPostPaths.mockResolvedValue(paths);

    expect(await (await GET(request("커넥션 풀"))).json()).toEqual({ paths });
    expect(searchPostPaths).toHaveBeenCalledWith("커넥션 풀");
  });

  it("빈 낱말이면 조회하지 않는다", async () => {
    expect(await (await GET(request("  "))).json()).toEqual({ paths: [] });
    expect(searchPostPaths).not.toHaveBeenCalled();
  });

  it("조회가 실패하면 맞는 글이 없는 것처럼 답하지 않는다", async () => {
    searchPostPaths.mockRejectedValue(new Error("db down"));
    const response = await GET(request("커넥션"));

    expect(response.status).toBe(500);
    expect(await response.json()).not.toHaveProperty("paths");
  });
});
