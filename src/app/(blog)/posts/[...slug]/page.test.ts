import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPost: vi.fn(),
}));

// vitest node 환경에서 server-only 가드 우회
vi.mock("server-only", () => ({}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: vi.fn(() => ({
    post: { getPost: mocks.getPost },
  })),
}));

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.com" },
}));

vi.mock("@/lib/logger", () => ({
  default: { child: vi.fn().mockReturnValue({ warn: vi.fn(), error: vi.fn() }) },
}));

const params = (slug: string[]) => ({ params: Promise.resolve({ slug }) });

describe("글 상세 generateMetadata", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("글이 없으면 색인을 막는다", async () => {
    mocks.getPost.mockResolvedValue(null);

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params(["없는글.md"]));

    expect(metadata.robots).toEqual({ index: false, follow: false });
  });

  // 조회 실패는 "없는 글"과 다르게 다뤄야 한다.
  // 이 catch 는 파싱·추출까지 덮으므로, DB 가 잠깐 흔들리는 동안
  // 살아 있는 글에 noindex 를 붙이면 프리렌더 캐시에 그대로 굳는다.
  it("조회가 실패하면 색인 여부를 단언하지 않는다", async () => {
    mocks.getPost.mockRejectedValue(new Error("db down"));

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params(["오류.md"]));

    expect(metadata.robots).toBeUndefined();
  });

  it("정상 글에는 robots 를 붙이지 않는다", async () => {
    mocks.getPost.mockResolvedValue({
      content: "# 제목\n\n본문이다.",
      post: { title: "제목", createdAt: null, updatedAt: null, thumbnailUrl: null },
    });

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params(["정상글.md"]));

    expect(metadata.robots).toBeUndefined();
  });

  // frontmatter 로 색인을 끈 글은 follow 를 유지해야 한다 (ADR-005).
  it("frontMatter.index === false 는 follow 를 유지한다", async () => {
    mocks.getPost.mockResolvedValue({
      content: "---\nindex: false\n---\n\n# 제목\n\n본문이다.",
      post: { title: "제목", createdAt: null, updatedAt: null, thumbnailUrl: null },
    });

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params(["숨긴글.md"]));

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});

describe("글 상세 페이지의 없는 글과 조회 실패", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("글이 없으면 404 로 응답한다", async () => {
    mocks.getPost.mockResolvedValue(null);

    const { default: PostPage } = await import("./page");

    await expect(PostPage(params(["없는글.md"]))).rejects.toMatchObject({
      digest: "NEXT_HTTP_ERROR_FALLBACK;404",
    });
  });

  // 404 로 바꾸면 살아 있는 글이 404 로 캐시되어 DB 가 복구된 뒤에도 남는다.
  it("DB 조회가 실패하면 404 로 바꾸지 않고 오류를 그대로 던진다", async () => {
    mocks.getPost.mockRejectedValue(new Error("db down"));

    const { default: PostPage } = await import("./page");

    await expect(PostPage(params(["살아있는글.md"]))).rejects.toThrow("db down");
  });
});
