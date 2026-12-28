import { beforeEach, describe, expect, it, vi } from "vitest";

import { MissingPage } from "@/app/missing-page";

const mocks = vi.hoisted(() => ({
  getFolderContents: vi.fn(),
  getReadmeMentionSources: vi.fn(),
  getCrossCategoryPosts: vi.fn(),
  getAllPostsForList: vi.fn(),
  getContentsByPaths: vi.fn(),
}));

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  cache: <T>(fn: T) => fn,
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: vi.fn(() => ({
    folder: {
      getFolderContents: mocks.getFolderContents,
      getReadmeMentionSources: mocks.getReadmeMentionSources,
    },
    post: {
      getCrossCategoryPosts: mocks.getCrossCategoryPosts,
      getAllPostsForList: mocks.getAllPostsForList,
      getContentsByPaths: mocks.getContentsByPaths,
    },
  })),
}));

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.com" },
}));

vi.mock("@/lib/logger", () => ({
  default: {
    child: vi.fn().mockReturnValue({ warn: vi.fn() }),
  },
}));

vi.mock("@/services", () => ({
  createGlossaryService: vi.fn(),
}));

vi.mock("@/components/MarkdownRenderer", () => ({ MarkdownRenderer: vi.fn() }));
vi.mock("@/components/JsonLd", () => ({ BreadcrumbJsonLd: vi.fn() }));

import FolderPage, { generateMetadata } from "./page";

const directPost = {
  title: "글",
  path: "AI/intro.md",
  slug: "intro.md",
  category: "AI",
  categories: ["AI"],
  subcategory: null,
  folders: ["AI"],
  description: null,
  thumbnailUrl: null,
};

const params = Promise.resolve({ path: ["AI"] });

describe("category generateMetadata", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getReadmeMentionSources.mockResolvedValue([]);
    mocks.getFolderContents.mockResolvedValue({
      folders: [],
      posts: [],
      readme: null,
    });
    mocks.getCrossCategoryPosts.mockResolvedValue([]);
    mocks.getAllPostsForList.mockResolvedValue([]);
    mocks.getContentsByPaths.mockResolvedValue(["본문이다."]);
  });

  it("내용이 전혀 없으면 noindex, nofollow 를 유지하고 canonical 을 내지 않는다", async () => {
    const metadata = await generateMetadata({ params });

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeNull();
  });

  it("교차 글만 있는 얇은 카테고리는 noindex·follow를 반환한다", async () => {
    mocks.getCrossCategoryPosts.mockResolvedValue([directPost]);

    const metadata = await generateMetadata({ params });

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it("README가 800바이트이면 색인 제한을 반환하지 않는다", async () => {
    mocks.getFolderContents.mockResolvedValue({
      folders: [],
      posts: [],
      readme: "a".repeat(800),
    });

    const metadata = await generateMetadata({ params });

    expect(metadata.robots).toBeUndefined();
  });

  it("직속 글이 5개이면 색인 제한을 반환하지 않는다", async () => {
    mocks.getFolderContents.mockResolvedValue({
      folders: [],
      posts: Array.from({ length: 5 }, (_, index) => ({
        ...directPost,
        path: `AI/post-${index}.md`,
      })),
      readme: null,
    });

    const metadata = await generateMetadata({ params });

    expect(metadata.robots).toBeUndefined();
  });

  it("보이는 글이 모두 색인에서 빠졌으면 README 가 길어도 noindex, follow 를 반환한다", async () => {
    const createdAt = new Date("2026-01-01");
    mocks.getFolderContents.mockResolvedValue({ folders: [], posts: [directPost], readme: "a".repeat(800) });
    mocks.getAllPostsForList.mockResolvedValue([
      { title: "하위", path: "ai/RAG/a.md", category: "ai", categories: ["ai"], createdAt },
      { title: "교차", path: "java/b.md", category: "java", categories: ["java", "AI"], createdAt },
      { title: "다른 폴더", path: "java/c.md", category: "java", categories: ["java"], createdAt },
    ]);
    mocks.getContentsByPaths.mockResolvedValue(["---\nindex: false\n---\n\n본문이다."]);

    const metadata = await generateMetadata({ params });

    expect(metadata.robots).toEqual({ index: false, follow: true });
    expect(mocks.getContentsByPaths).toHaveBeenCalledWith(["ai/RAG/a.md", "java/b.md"]);
  });

  it("글 원문 조회가 실패하면 색인에서 빼지 않고 오류를 던진다", async () => {
    mocks.getFolderContents.mockResolvedValue({ folders: [], posts: [directPost], readme: null });
    mocks.getContentsByPaths.mockRejectedValue(new Error("db down"));

    await expect(generateMetadata({ params })).rejects.toThrow("db down");
  });
});

describe("소문자 주소로 연 폴더", () => {
  const lowercase = { params: Promise.resolve({ path: ["ai", "rag"] }) };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getReadmeMentionSources.mockResolvedValue([]);
    mocks.getFolderContents.mockResolvedValue({ folders: [], posts: [directPost], readme: "[글](./a.md)" });
    mocks.getCrossCategoryPosts.mockResolvedValue([]);
    mocks.getAllPostsForList.mockResolvedValue([
      { title: "글", path: "AI/RAG/a.md", category: "AI", categories: ["AI"], createdAt: new Date("2026-01-01") },
    ]);
    mocks.getContentsByPaths.mockResolvedValue(["본문이다."]);
  });

  it("canonical 은 소문자로 두고 제목과 설명은 글 경로의 표기로 보인다", async () => {
    expect(await generateMetadata(lowercase)).toMatchObject({
      title: "RAG",
      description: "AI > RAG 폴더의 모든 글을 확인하세요.",
      alternates: { canonical: "https://example.com/category/ai/rag" },
      openGraph: { images: [{ url: "https://example.com/api/og/category/AI/RAG" }] },
    });
  });

  it("README 앞표지에 이름과 설명이 있으면 검색 결과와 공유 제목에 그 값을 쓴다", async () => {
    mocks.getReadmeMentionSources.mockResolvedValue([
      { path: "AI/RAG", readme: "---\ntitle: 문서 검색\ndescription: 답의 근거를 찾는 방법\n---\n" },
    ]);
    expect(await generateMetadata(lowercase)).toMatchObject({
      title: "문서 검색",
      description: "답의 근거를 찾는 방법",
    });
  });
});

describe("카테고리 페이지의 없는 폴더와 조회 실패", () => {
  const emptyFolder = { folders: [], posts: [], readme: null };

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getReadmeMentionSources.mockResolvedValue([]);
    mocks.getFolderContents.mockResolvedValue(emptyFolder);
    mocks.getCrossCategoryPosts.mockResolvedValue([]);
    mocks.getAllPostsForList.mockResolvedValue([]);
  });

  // 목록이 빈 채로 캐시되면 살아 있는 주제가 글 0편으로 보인다.
  it("목록 조회가 실패하면 글 0편으로 보이지 않고 오류를 던진다", async () => {
    mocks.getFolderContents.mockResolvedValue({ ...emptyFolder, posts: [directPost] });
    mocks.getAllPostsForList.mockRejectedValue(new Error("db down"));

    await expect(FolderPage({ params })).rejects.toThrow("db down");
  });

  it("폴더와 글이 모두 없으면 404 로 응답하는 없는 주소 화면을 보인다", async () => {
    await expect(FolderPage({ params })).resolves.toMatchObject({ type: MissingPage });
  });

  // 빈 폴더로 바꾸면 살아 있는 카테고리가 404 와 noindex 로 캐시된다.
  it("폴더 조회가 실패하면 404 로 바꾸지 않고 오류를 그대로 던진다", async () => {
    mocks.getFolderContents.mockRejectedValue(new Error("db down"));

    await expect(FolderPage({ params })).rejects.toThrow("db down");
    await expect(generateMetadata({ params })).rejects.toThrow("db down");
  });

  it("폴더가 비었는데 교차 글 조회가 실패하면 404 로 단정하지 않는다", async () => {
    mocks.getCrossCategoryPosts.mockRejectedValue(new Error("db down"));

    await expect(FolderPage({ params })).rejects.toThrow("db down");
  });

  it("폴더에 글이 있으면 교차 글 조회가 실패해도 페이지를 보여준다", async () => {
    mocks.getFolderContents.mockResolvedValue({
      ...emptyFolder,
      posts: [directPost],
    });
    mocks.getCrossCategoryPosts.mockRejectedValue(new Error("db down"));

    await expect(FolderPage({ params })).resolves.toBeTruthy();
  });
});
