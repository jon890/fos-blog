import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getPost: vi.fn(),
  getFolderContents: vi.fn(),
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: vi.fn(() => ({
    post: { getPost: mocks.getPost, getCrossCategoryPosts: vi.fn().mockResolvedValue([]) },
    folder: { getFolderContents: mocks.getFolderContents },
  })),
}));
vi.mock("@/lib/logger", () => ({
  default: {
    child: vi.fn().mockReturnValue({ warn: vi.fn(), error: vi.fn() }),
  },
}));
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor() {
      super(null, { status: 200 });
    }
  },
}));

import { GET as getCategoryImage } from "./category/[...path]/route";
import { GET as getPostImage } from "./posts/[...slug]/route";

const request = {} as NextRequest;

describe("이름에 % 가 있을 때의 공유 이미지", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPost.mockResolvedValue(null);
    mocks.getFolderContents.mockResolvedValue({
      folders: [],
      posts: [],
      readme: null,
    });
  });

  it("글 공유 이미지가 디코딩 오류로 실패하지 않는다", async () => {
    const params = Promise.resolve({ slug: ["AI", "100%.md"] });

    await getPostImage(request, { params });

    expect(mocks.getPost).toHaveBeenCalledWith("AI/100%.md");
  });

  it("카테고리 공유 이미지가 디코딩 오류로 실패하지 않는다", async () => {
    const params = Promise.resolve({ path: ["C%"] });

    await getCategoryImage(request, { params });

    expect(mocks.getFolderContents).toHaveBeenCalledWith("C%");
  });
});
