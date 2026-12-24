import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getFolderContents: vi.fn(),
  getCrossCategoryPosts: vi.fn(),
  renderShareImage: vi.fn(),
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: () => ({
    folder: { getFolderContents: mocks.getFolderContents },
    post: { getCrossCategoryPosts: mocks.getCrossCategoryPosts },
  }),
}));
vi.mock("@/lib/og/share-image", () => ({
  fullCover: vi.fn(),
  renderShareImage: mocks.renderShareImage,
}));

import { TOPICS } from "@/lib/category-meta";
import { GET } from "./route";

async function drawn(...path: string[]) {
  await GET({} as NextRequest, { params: Promise.resolve({ path }) });
  return mocks.renderShareImage.mock.lastCall?.[0];
}

describe("주제 공유 이미지의 글", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getFolderContents.mockResolvedValue({ folders: [], posts: [], readme: null });
    mocks.getCrossCategoryPosts.mockResolvedValue([]);
  });

  it("주제의 첫 화면은 주소의 대소문자와 관계없이 주제 이름과 설명을 쓴다", async () => {
    const { name, description, color } = TOPICS.AI;
    expect(await drawn("ai")).toMatchObject({ title: name, description, background: color });
  });

  it("하위 폴더는 폴더 이름을 제목으로 쓰고 주제 이름을 옆에 적는다", async () => {
    expect(await drawn("mlops", "llm-serving")).toMatchObject({
      title: "llm-serving",
      description: undefined,
      meta: [TOPICS.mlops.name, "글 0편"],
    });
  });

  it("주제 표에 없는 폴더는 폴더 이름과 '그 밖의 글' 을 쓴다", async () => {
    expect(await drawn("linux")).toMatchObject({ title: "linux", meta: [TOPICS.etc.name, "글 0편"] });
  });

  it("글 수에 하위 폴더의 글과 다른 폴더에서 함께 적은 글을 더한다", async () => {
    mocks.getFolderContents.mockResolvedValue({
      folders: [{ count: 1200 }, { count: 30 }],
      posts: [{}, {}],
      readme: null,
    });
    mocks.getCrossCategoryPosts.mockResolvedValue([{}]);
    expect(await drawn("database")).toMatchObject({ meta: ["글 1,233편"] });
  });
});
