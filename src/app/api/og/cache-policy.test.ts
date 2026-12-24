import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getRepositories: vi.fn(),
  getPost: vi.fn(),
  getFolderContents: vi.fn(),
  getCrossCategoryPosts: vi.fn(),
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: mocks.getRepositories,
}));
vi.mock("@/lib/logger", () => ({
  default: {
    child: vi.fn().mockReturnValue({ warn: vi.fn(), error: vi.fn() }),
  },
}));

import { GET as getCategoryImage } from "./category/[...path]/route";
import { GET as getPostImage } from "./posts/[...slug]/route";

const request = {} as NextRequest;
// next/og 를 mock 하지 않아 ImageResponse 가 실제로 붙이는 머리말을 본다.
const IMAGE_CACHE_CONTROL = "public, max-age=0, must-revalidate";

const postImage = () =>
  getPostImage(request, { params: Promise.resolve({ slug: ["AI", "a.md"] }) });
const categoryImage = () =>
  getCategoryImage(request, { params: Promise.resolve({ path: ["AI"] }) });

const post = {
  title: "글",
  path: "AI/a.md",
  slug: "AI/a.md",
  category: "AI",
};

async function expectImage(response: Response) {
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("image/png");
  expect(response.headers.get("cache-control")).toBe(IMAGE_CACHE_CONTROL);
  expect((await response.arrayBuffer()).byteLength).toBeGreaterThan(1_000);
}

function expectUncachedError(response: Response) {
  expect(response.status).toBe(503);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(response.headers.get("content-type")).not.toContain("image/");
}

describe("공유 이미지의 상태 코드와 캐시 머리말", () => {
  beforeEach(() => {
    // next/og 는 글꼴에 없는 글자를 외부에서 받는다. 외부가 막혀도 그려지는지 보려고 외부 주소만 실패시킨다.
    // 자체 wasm 도 fetch 로 읽으므로 외부 주소가 아니면 그대로 둔다.
    const originalFetch = globalThis.fetch;
    vi.stubGlobal("fetch", (async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!/^https?:/.test(url)) return originalFetch(input, init);
      throw new TypeError("fetch failed");
    }) satisfies typeof fetch);
    mocks.getPost.mockReset();
    mocks.getFolderContents.mockReset();
    mocks.getCrossCategoryPosts.mockReset().mockResolvedValue([]);
    mocks.getRepositories.mockReset().mockReturnValue({
      post: { getPost: mocks.getPost, getCrossCategoryPosts: mocks.getCrossCategoryPosts },
      folder: { getFolderContents: mocks.getFolderContents },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("글: 정상 이미지", async () => {
    mocks.getPost.mockResolvedValue({ content: "# 글\n\n본문", post });
    await expectImage(await postImage());
  });

  it("글: 제목에 이모지와 기호가 있어도 외부에서 받지 않고 그린다", async () => {
    mocks.getPost.mockResolvedValue({ content: "# C++ → O(n²) 🚀 👨‍👩‍👧 1️⃣", post });
    await expectImage(await postImage());
  });

  it("글: 글꼴에 없는 글자를 외부에서 받지 못해도 나머지를 그린다", async () => {
    mocks.getPost.mockResolvedValue({ content: "# 뷁과 漢字", post });
    await expectImage(await postImage());
  });

  it("글: 그리지 못하면 깨진 이미지 대신 500", async () => {
    mocks.getPost.mockResolvedValue({ content: "# 글", post: { ...post, category: null } });
    const response = await postImage();
    expect(response.status).toBe(500);
    expect(response.headers.get("content-type")).not.toContain("image/");
  });

  it("글: 없는 글은 대체 이미지", async () => {
    mocks.getPost.mockResolvedValue(null);
    await expectImage(await postImage());
  });

  it("글: 조회 실패는 캐시에 남지 않는 오류", async () => {
    mocks.getPost.mockRejectedValue(new Error("DB down"));
    expectUncachedError(await postImage());
  });

  it("카테고리: 정상 이미지", async () => {
    mocks.getFolderContents.mockResolvedValue({
      folders: [],
      posts: [post],
      readme: null,
    });
    await expectImage(await categoryImage());
  });

  it("카테고리: 없는 카테고리는 글 0개 이미지", async () => {
    mocks.getFolderContents.mockResolvedValue({
      folders: [],
      posts: [],
      readme: null,
    });
    await expectImage(await categoryImage());
  });

  it("카테고리: 조회 실패는 캐시에 남지 않는 오류", async () => {
    mocks.getFolderContents.mockRejectedValue(new Error("DB down"));
    expectUncachedError(await categoryImage());
  });

  it("카테고리: 다른 폴더의 글을 조회하지 못해도 캐시에 남지 않는 오류", async () => {
    mocks.getFolderContents.mockResolvedValue({ folders: [], posts: [post], readme: null });
    mocks.getCrossCategoryPosts.mockRejectedValue(new Error("DB down"));
    expectUncachedError(await categoryImage());
  });

  it.each([
    ["글", postImage],
    ["카테고리", categoryImage],
  ])("%s: DB 연결을 만들지 못해도 캐시에 남지 않는 오류", async (_name, render) => {
    mocks.getRepositories.mockImplementation(() => {
      throw new Error("Database not configured");
    });
    expectUncachedError(await render());
  });
});
