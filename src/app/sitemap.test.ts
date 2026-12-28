import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCategories: vi.fn(),
  getReadmeLengths: vi.fn(),
  getAllPostsForSitemap: vi.fn(),
  countTerms: vi.fn(),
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
    glossary: { countTerms: mocks.countTerms },
  })),
}));

import type { PostRepository } from "@/infra/db/repositories/PostRepository";
import sitemap, { dynamic } from "./sitemap";

// 모듈을 불러올 때 한 번만 부르므로 clearAllMocks 가 지우기 전에 옮겨 둔다.
const cacheOptions = mocks.unstableCache.mock.calls.map((call: unknown[]) => call[2]);

const now = new Date("2026-08-10T00:00:00.000Z");

type SitemapPost = Awaited<ReturnType<PostRepository["getAllPostsForSitemap"]>>[number];

function makePost(path: string, values: Partial<SitemapPost> = {}): SitemapPost {
  return {
    path,
    categories: [path.split("/")[0]],
    content: "# 제목\n\n본문이다.",
    updatedAt: new Date("2026-08-01T00:00:00.000Z"),
    ...values,
  };
}

async function getEntries() {
  return new Map((await sitemap()).map((page) => [page.url.replace("https://example.com", "") || "/", page]));
}

describe("sitemap", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(now);
    mocks.getCategories.mockResolvedValue([]);
    mocks.getReadmeLengths.mockResolvedValue(new Map());
    mocks.getAllPostsForSitemap.mockResolvedValue([]);
    mocks.countTerms.mockResolvedValue(1);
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
      makePost("AI/agent/intro.md", { updatedAt }),
      makePost("ai/agent/second.md", { updatedAt: null }),
    ]);

    const result = await sitemap();
    const urls = result.map(({ url }) => url);

    expect(urls).toContain("https://example.com");
    expect(urls).toContain("https://example.com/posts/AI/agent/intro.md");
    expect(urls.filter((url) => url === "https://example.com/category/ai")).toHaveLength(1);
    expect(urls.filter((url) => url === "https://example.com/category/ai/agent")).toHaveLength(1);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("주소마다 정한 갱신 주기와 우선순위를 내보낸다", async () => {
    const updatedAt = new Date("2026-08-09T00:00:00.000Z");
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getReadmeLengths.mockResolvedValue(new Map([["ai", 800]]));
    mocks.getAllPostsForSitemap.mockResolvedValue([makePost("AI/intro.md", { updatedAt })]);

    const result = await sitemap();

    expect(result.find(({ url }) => url === "https://example.com")).toEqual({
      url: "https://example.com",
      lastModified: updatedAt,
      changeFrequency: "daily",
      priority: 1,
    });
    expect(result.find(({ url }) => url === "https://example.com/category/ai")).toEqual({
      url: "https://example.com/category/ai",
      lastModified: updatedAt,
      changeFrequency: "weekly",
      priority: 0.6,
    });
    expect(result.find(({ url }) => url === "https://example.com/posts/AI/intro.md")).toEqual({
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

  it("등록된 용어가 없으면 용어 사전만 뺀다", async () => {
    const before = [...(await getEntries()).keys()];
    mocks.countTerms.mockResolvedValue(0);

    expect([...(await getEntries()).keys()]).toEqual(before.filter((path) => path !== "/glossary"));
    expect(before).toContain("/glossary");
  });

  it("두 임계에 미달하는 얇은 카테고리를 제외한다", async () => {
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getAllPostsForSitemap.mockResolvedValue([makePost("AI/intro.md")]);

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).not.toContain("https://example.com/category/ai");
    expect(urls).toContain("https://example.com/posts/AI/intro.md");
  });

  it("README 바이트 임계를 넘는 카테고리를 유지한다", async () => {
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getReadmeLengths.mockResolvedValue(new Map([["ai", 800]]));
    mocks.getAllPostsForSitemap.mockResolvedValue([makePost("AI/intro.md")]);

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).toContain("https://example.com/category/ai");
  });

  it("직속 글 수 임계를 넘는 카테고리를 유지한다", async () => {
    mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
    mocks.getAllPostsForSitemap.mockResolvedValue(
      Array.from({ length: 5 }, (_, index) => makePost(`AI/post-${index}.md`)),
    );

    const urls = (await sitemap()).map(({ url }) => url);

    expect(urls).toContain("https://example.com/category/ai");
  });

  it("목록에서 뺀 폴더는 글이 많고 README 가 길어도 카테고리 주소를 빼고, 글 주소는 그대로 넣는다", async () => {
    mocks.getCategories.mockResolvedValue([{ slug: "resume" }, { slug: "java" }]);
    mocks.getReadmeLengths.mockResolvedValue(new Map(["resume", "resume/old", "java"].map((path) => [path, 800])));
    mocks.getAllPostsForSitemap.mockResolvedValue([
      ...Array.from({ length: 5 }, (_, index) => makePost(`resume/sample-${index}.md`)),
      makePost("Resume/old/sample.md"),
      makePost("java/a.md"),
    ]);

    const paths = [...(await getEntries()).keys()];

    expect(paths.filter((path) => path.startsWith("/category/"))).toEqual(["/category/java"]);
    expect(paths.filter((path) => path.startsWith("/posts/"))).toHaveLength(7);
  });

  it("목록에서 뺀 글만 다른 폴더를 categories 로 적었으면 그 폴더의 색인 여부와 날짜에 넣지 않는다", async () => {
    const older = new Date("2026-08-01T00:00:00.000Z");
    const newer = new Date("2026-08-05T00:00:00.000Z");
    mocks.getReadmeLengths.mockResolvedValue(new Map(["java", "go"].map((path) => [path, 800])));
    mocks.getAllPostsForSitemap.mockResolvedValue([
      makePost("resume/sample.md", { categories: ["resume", "java", "go"], updatedAt: newer }),
      makePost("java/a.md", { updatedAt: older }),
      makePost("go/a.md", { content: "---\nindex: false\n---\n\n본문이다." }),
    ]);

    const entries = await getEntries();

    expect(entries.get("/category/java")?.lastModified).toEqual(older);
    expect(entries.has("/category/go")).toBe(false);
  });

  it.each([
    ["카테고리", mocks.getCategories],
    ["폴더 README", mocks.getReadmeLengths],
    ["글", mocks.getAllPostsForSitemap],
    ["용어 수", mocks.countTerms],
  ])("%s 조회가 실패하면 글이 빠진 sitemap 을 돌려주지 않고 오류를 던진다", async (_name, query) => {
    const error = new Error("DB down");
    query.mockRejectedValue(error);

    await expect(sitemap()).rejects.toBe(error);
  });

  it("빌드 때 미리 만들지 않고 요청 때 만든 결과를 60초 동안 캐시한다", () => {
    expect(dynamic).toBe("force-dynamic");
    expect(cacheOptions).toEqual([{ revalidate: 60 }]);
  });

  describe("날짜", () => {
    const older = new Date("2026-08-01T00:00:00.000Z");
    const newer = new Date("2026-08-05T00:00:00.000Z");
    const newest = new Date("2026-08-07T00:00:00.000Z");
    const datelessPages = ["/glossary", "/about", "/privacy", "/contact"];

    beforeEach(() => {
      mocks.getCategories.mockResolvedValue([{ slug: "AI" }, { slug: "java" }]);
      mocks.getReadmeLengths.mockResolvedValue(
        new Map(["ai", "ai/rag", "ai/rag/deep", "java"].map((path) => [path, 800])),
      );
    });

    it("같은 글로 시각을 달리해 두 번 만들어도 모든 날짜가 같다", async () => {
      mocks.getAllPostsForSitemap.mockResolvedValue([
        makePost("AI/RAG/deep/a.md"),
        makePost("java/b.md", { updatedAt: null }),
      ]);

      const first = await sitemap();
      vi.setSystemTime(new Date("2026-09-01T00:00:00.000Z"));
      const second = await sitemap();

      expect(second).toEqual(first);
    });

    it("카테고리와 하위 폴더는 그 아래 글 가운데 가장 늦은 날짜를 쓴다", async () => {
      mocks.getAllPostsForSitemap.mockResolvedValue([
        makePost("AI/a.md", { updatedAt: older }),
        makePost("ai/RAG/deep/b.md", { updatedAt: newest }),
        makePost("AI/RAG/c.md", { updatedAt: newer }),
        makePost("AI/RAG/deep/d.md", { updatedAt: older }),
        makePost("java/e.md", { updatedAt: newer }),
      ]);

      const entries = await getEntries();

      expect(entries.get("/category/ai")?.lastModified).toEqual(newest);
      expect(entries.get("/category/ai/rag")?.lastModified).toEqual(newest);
      expect(entries.get("/category/ai/rag/deep")?.lastModified).toEqual(newest);
      expect(entries.get("/category/java")?.lastModified).toEqual(newer);
    });

    it("이름의 앞부분만 같은 폴더의 글은 날짜에 넣지 않는다", async () => {
      mocks.getAllPostsForSitemap.mockResolvedValue([
        makePost("java/a.md", { updatedAt: older }),
        makePost("javascript/b.md", { updatedAt: newest }),
      ]);

      expect((await getEntries()).get("/category/java")?.lastModified).toEqual(older);
    });

    it("다른 폴더의 글이 categories 로 나오는 화면은 그 글의 날짜도 보고, 나오지 않는 상위 폴더는 보지 않는다", async () => {
      mocks.getAllPostsForSitemap.mockResolvedValue([
        makePost("AI/RAG/a.md", { updatedAt: older }),
        makePost("java/b.md", { categories: ["java", "ai/RAG"], updatedAt: newest }),
      ]);

      const entries = await getEntries();

      expect(entries.get("/category/ai/rag")?.lastModified).toEqual(newest);
      expect(entries.get("/category/ai")?.lastModified).toEqual(older);
    });

    it("홈과 전체 카테고리는 모든 글 가운데 가장 늦은 날짜를 쓴다", async () => {
      mocks.getAllPostsForSitemap.mockResolvedValue([
        makePost("AI/a.md", { updatedAt: older }),
        makePost("java/b.md", { updatedAt: newest }),
        makePost("AI/c.md", { updatedAt: newer }),
      ]);

      const entries = await getEntries();

      expect(entries.get("/")?.lastModified).toEqual(newest);
      expect(entries.get("/categories")?.lastModified).toEqual(newest);
    });

    it.each(datelessPages)("글로 날짜를 알 수 없는 %s 에는 날짜를 넣지 않는다", async (path) => {
      mocks.getAllPostsForSitemap.mockResolvedValue([makePost("AI/a.md")]);

      const page = (await getEntries()).get(path);

      expect(page).toBeDefined();
      expect(page).not.toHaveProperty("lastModified");
    });

    it.each([
      ["없으면", null],
      ["깨졌으면", new Date(Number.NaN)],
    ])("글의 날짜가 %s 그 글과 카테고리에 날짜를 넣지 않는다", async (_name, updatedAt) => {
      mocks.getAllPostsForSitemap.mockResolvedValue([
        makePost("AI/a.md", { updatedAt }),
        makePost("java/b.md", { updatedAt: older }),
      ]);

      const entries = await getEntries();

      expect(entries.get("/posts/AI/a.md")).toBeDefined();
      expect(entries.get("/posts/AI/a.md")).not.toHaveProperty("lastModified");
      expect(entries.get("/category/ai")).not.toHaveProperty("lastModified");
      expect(entries.get("/")?.lastModified).toEqual(older);
    });

    it("글이 하나도 없으면 날짜 없이 사이트맵을 만든다", async () => {
      const entries = await getEntries();

      expect([...entries.keys()]).toEqual(["/", "/categories", ...datelessPages]);
      for (const page of entries.values()) expect(page).not.toHaveProperty("lastModified");
    });
  });

  describe("색인에서 뺀 글", () => {
    const hidden = "---\ntitle: 제목\nindex: false\n---\n\n본문이다.";

    it("index: false 인 글만 빼고 나머지 글은 남긴다", async () => {
      mocks.getAllPostsForSitemap.mockResolvedValue([
        makePost("AI/hidden.md", { content: hidden }),
        makePost("AI/shown.md", { content: hidden.replace("false", "true") }),
        makePost("AI/plain.md"),
      ]);

      const paths = [...(await getEntries()).keys()].filter((path) => path.startsWith("/posts/"));

      expect(paths).toEqual(["/posts/AI/shown.md", "/posts/AI/plain.md"]);
    });

    it.each([
      ["원문이 없으면", null],
      ["frontmatter 가 닫히지 않았으면", "---\nindex: false\n\n본문이다."],
    ])("%s 글을 넣는다", async (_name, content) => {
      mocks.getAllPostsForSitemap.mockResolvedValue([makePost("AI/a.md", { content })]);

      expect((await getEntries()).has("/posts/AI/a.md")).toBe(true);
    });

    it("보이는 글이 모두 색인에서 빠진 카테고리는 README 가 길어도 빼고, 다른 폴더의 색인하는 글을 보이면 남긴다", async () => {
      mocks.getCategories.mockResolvedValue([{ slug: "AI" }, { slug: "java" }]);
      mocks.getReadmeLengths.mockResolvedValue(new Map(["ai", "java", "database"].map((path) => [path, 800])));
      mocks.getAllPostsForSitemap.mockResolvedValue([
        makePost("AI/hidden.md", { content: hidden }),
        makePost("java/hidden.md", { content: hidden }),
        makePost("database/shown.md", { categories: ["database", "Java"] }),
      ]);

      const paths = [...(await getEntries()).keys()].filter((path) => path.startsWith("/category/"));

      expect(paths.sort()).toEqual(["/category/database", "/category/java"]);
    });

    it("카테고리 화면에는 나오므로 카테고리의 주소와 날짜에는 넣는다", async () => {
      const updatedAt = new Date("2026-08-07T00:00:00.000Z");
      mocks.getCategories.mockResolvedValue([{ slug: "AI" }]);
      mocks.getAllPostsForSitemap.mockResolvedValue([
        ...Array.from({ length: 4 }, (_, index) => makePost(`AI/post-${index}.md`)),
        makePost("AI/hidden.md", { content: hidden, updatedAt }),
      ]);

      const entries = await getEntries();

      expect(entries.get("/category/ai")?.lastModified).toEqual(updatedAt);
      expect(entries.get("/")?.lastModified).toEqual(updatedAt);
    });
  });
});
