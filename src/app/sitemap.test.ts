import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCategories: vi.fn(),
  getReadmeLengths: vi.fn(),
  getAllPostsForSitemap: vi.fn(),
  unstableCache: vi.fn((callback: () => Promise<unknown>) => callback),
}));

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.com" },
}));

vi.mock("next/cache", () => ({ unstable_cache: mocks.unstableCache }));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: vi.fn(() => ({
    category: { getCategories: mocks.getCategories },
    folder: { getReadmeLengths: mocks.getReadmeLengths },
    post: { getAllPostsForSitemap: mocks.getAllPostsForSitemap },
  })),
}));

import sitemap, { dynamic } from "./sitemap";

// 모듈을 불러올 때 한 번만 부르므로 clearAllMocks 가 지우기 전에 옮겨 둔다.
const cacheOptions = mocks.unstableCache.mock.calls.map((call: unknown[]) => call[2]);

const now = new Date("2026-08-10T00:00:00.000Z");

describe("sitemap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    mocks.getCategories.mockResolvedValue([]);
    mocks.getReadmeLengths.mockResolvedValue(new Map());
    mocks.getAllPostsForSitemap.mockResolvedValue([]);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("카테고리 경로를 소문자로 정규화하고 URL 중복을 제거한다", async () => {
    const updatedAt = new Date("2026-08-09T00:00:00.000Z");
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getReadmeLengths.mockResolvedValue(
      new Map([
        ["ai", 800],
        ["ai/agent", 800],
      ]),
    );
    mocks.getAllPostsForSitemap.mockResolvedValue([
      { path: "AI/agent/intro.md", updatedAt },
      { path: "ai/agent/second.md", updatedAt: null },
    ]);

    const result = await sitemap();
    const urls = result.map(({ url }) => url);

    expect(urls).toContain("https://example.com");
    expect(urls).toContain("https://example.com/posts/AI/agent/intro.md");
    expect(urls.filter((url) => url === "https://example.com/category/ai")).toHaveLength(1);
    expect(
      urls.filter((url) => url === "https://example.com/category/ai/agent"),
    ).toHaveLength(1);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("기존 sitemap 메타데이터 값을 유지한다", async () => {
    const updatedAt = new Date("2026-08-09T00:00:00.000Z");
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getReadmeLengths.mockResolvedValue(new Map([["ai", 800]]));
    mocks.getAllPostsForSitemap.mockResolvedValue([
      { path: "AI/intro.md", updatedAt },
    ]);

    const result = await sitemap();

    expect(result.find(({ url }) => url === "https://example.com")).toEqual({
      url: "https://example.com",
      lastModified: now,
      changeFrequency: "daily",
      priority: 1,
    });
    expect(
      result.find(({ url }) => url === "https://example.com/category/ai"),
    ).toEqual({
      url: "https://example.com/category/ai",
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.6,
    });
    expect(
      result.find(
        ({ url }) => url === "https://example.com/posts/AI/intro.md",
      ),
    ).toEqual({
      url: "https://example.com/posts/AI/intro.md",
      lastModified: updatedAt,
      changeFrequency: "monthly",
      priority: 0.8,
    });
  });

  it("동적 항목이 없으면 정적 페이지만 반환한다", async () => {
    const result = await sitemap();

    expect(result).toHaveLength(6);
    expect(result.every(({ url }) => !url.includes("/category/"))).toBe(true);
    expect(result.every(({ url }) => !url.includes("/posts/"))).toBe(true);
  });

  it("두 임계에 미달하는 얇은 카테고리를 제외한다", async () => {
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getAllPostsForSitemap.mockResolvedValue([
      { path: "AI/intro.md", updatedAt: now },
    ]);

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).not.toContain("https://example.com/category/ai");
    expect(urls).toContain("https://example.com/posts/AI/intro.md");
  });

  it("README 바이트 임계를 넘는 카테고리를 유지한다", async () => {
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getReadmeLengths.mockResolvedValue(new Map([["ai", 800]]));
    mocks.getAllPostsForSitemap.mockResolvedValue([
      { path: "AI/intro.md", updatedAt: now },
    ]);

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).toContain("https://example.com/category/ai");
  });

  it("직속 글 수 임계를 넘는 카테고리를 유지한다", async () => {
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getAllPostsForSitemap.mockResolvedValue(
      Array.from({ length: 5 }, (_, index) => ({
        path: `AI/post-${index}.md`,
        updatedAt: now,
      })),
    );

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).toContain("https://example.com/category/ai");
  });

  it.each([
    ["카테고리", mocks.getCategories],
    ["폴더 README", mocks.getReadmeLengths],
    ["글", mocks.getAllPostsForSitemap],
  ])(
    "%s 조회가 실패하면 글이 빠진 sitemap 을 돌려주지 않고 오류를 던진다",
    async (_name, query) => {
      const error = new Error("DB down");
      query.mockRejectedValue(error);

      await expect(sitemap()).rejects.toBe(error);
    },
  );

  it("빌드 때 미리 만들지 않고 요청 때 만든 결과를 60초 동안 캐시한다", () => {
    expect(dynamic).toBe("force-dynamic");
    expect(cacheOptions).toEqual([{ revalidate: 60 }]);
  });
});
