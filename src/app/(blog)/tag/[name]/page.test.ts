import { beforeEach, describe, expect, it, vi } from "vitest";
import { CATEGORY_INDEX_MIN_DIRECT_POSTS } from "@/lib/category-index-policy";

const mocks = vi.hoisted(() => ({
  countPostsByTag: vi.fn(),
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: vi.fn(() => ({
    post: { countPostsByTag: mocks.countPostsByTag },
  })),
}));

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.com" },
}));

vi.mock("@/lib/logger", () => ({
  default: { child: vi.fn().mockReturnValue({ warn: vi.fn() }) },
}));

const params = (name: string) => ({ params: Promise.resolve({ name }) });

describe("태그 페이지 generateMetadata", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("글이 기준만큼 있는 태그는 색인을 막지 않는다", async () => {
    mocks.countPostsByTag.mockResolvedValue(CATEGORY_INDEX_MIN_DIRECT_POSTS);

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params("java"));

    expect(metadata.robots).toBeUndefined();
  });

  it("글이 기준보다 적은 태그는 색인만 막고 글로 가는 링크는 따라가게 한다", async () => {
    mocks.countPostsByTag.mockResolvedValue(CATEGORY_INDEX_MIN_DIRECT_POSTS - 1);

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params("java"));

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });

  it.each(["java", "Java", "JAVA"])("%s 로 열어도 canonical 은 소문자 주소 하나를 가리킨다", async (name) => {
    mocks.countPostsByTag.mockResolvedValue(CATEGORY_INDEX_MIN_DIRECT_POSTS);

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params(name));

    expect(metadata.alternates?.canonical).toBe("https://example.com/tag/java");
  });

  // 태그 이름은 임의 문자열이라, 존재 확인 없이 색인을 허용하면
  // 아무 값이나 넣은 URL 이 전부 색인 대상이 된다.
  it("글이 없는 태그는 색인을 막고 canonical 을 내지 않는다", async () => {
    mocks.countPostsByTag.mockResolvedValue(0);

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params("존재하지않는태그"));

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeNull();
  });

  // 글이 있는 태그가 DB 장애로 색인에서 빠지는 편이 더 나쁘다.
  it("조회가 실패하면 색인 여부를 단언하지 않는다", async () => {
    mocks.countPostsByTag.mockRejectedValue(new Error("db down"));

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params("오류"));

    expect(metadata.robots).toBeUndefined();
  });
});

describe("태그 페이지 generateStaticParams", () => {
  // 이 선언이 없으면 요청마다 스트리밍해 loading 화면이 200 을 먼저 보낸다.
  it("ISR 로 동작하도록 빈 경로 목록을 선언해 없는 태그가 404 로 나가게 한다", async () => {
    const page = await import("./page");

    expect(page).toHaveProperty("generateStaticParams");
    expect(page.generateStaticParams()).toEqual([]);
  });
});

describe("태그 이름에 % 가 있을 때", () => {
  // ISR 에서는 메타데이터에서 난 URIError 가 페이지 전체를 500 으로 만든다.
  it("디코딩할 수 없는 이름은 그대로 써서 조회한다", async () => {
    mocks.countPostsByTag.mockResolvedValue(0);

    const { generateMetadata } = await import("./page");
    await generateMetadata(params("100%"));

    expect(mocks.countPostsByTag).toHaveBeenCalledWith("100%");
  });
});
