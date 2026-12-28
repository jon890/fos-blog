import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPostsBySeries: vi.fn(),
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: vi.fn(() => ({
    post: { getPostsBySeries: mocks.getPostsBySeries },
  })),
}));

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.com" },
}));

vi.mock("@/lib/logger", () => ({
  default: { child: vi.fn().mockReturnValue({ warn: vi.fn() }) },
}));

const params = (name: string) => ({ params: Promise.resolve({ name }) });

describe("시리즈 페이지 generateMetadata", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("글이 있는 시리즈는 색인을 막지 않는다", async () => {
    mocks.getPostsBySeries.mockResolvedValue([{ id: 1 }, { id: 2 }]);

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params("AI 서비스 실전 구축·운영"));

    expect(metadata.robots).toBeUndefined();
  });

  // 시리즈 이름은 임의 문자열이라, 존재 확인 없이 두면
  // 아무 값이나 넣은 URL 이 전부 색인 대상이 된다.
  it("글이 없는 시리즈는 색인을 막고 canonical 을 내지 않는다", async () => {
    mocks.getPostsBySeries.mockResolvedValue([]);

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params("없는시리즈"));

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeNull();
  });

  // 글이 있는 시리즈가 DB 장애로 색인에서 빠지는 편이 더 나쁘다.
  it("조회가 실패하면 색인 여부를 단언하지 않는다", async () => {
    mocks.getPostsBySeries.mockRejectedValue(new Error("db down"));

    const { generateMetadata } = await import("./page");
    const metadata = await generateMetadata(params("오류"));

    expect(metadata.robots).toBeUndefined();
  });
});

describe("시리즈 페이지 generateStaticParams", () => {
  // 이 선언이 없으면 요청마다 스트리밍해 loading 화면이 200 을 먼저 보낸다.
  it("ISR 로 동작하도록 빈 경로 목록을 선언해 없는 시리즈가 404 로 나가게 한다", async () => {
    const page = await import("./page");

    expect(page).toHaveProperty("generateStaticParams");
    expect(page.generateStaticParams()).toEqual([]);
  });
});

describe("시리즈 이름에 % 가 있을 때", () => {
  // ISR 에서는 메타데이터에서 난 URIError 가 페이지 전체를 500 으로 만든다.
  it("디코딩할 수 없는 이름은 그대로 써서 조회한다", async () => {
    mocks.getPostsBySeries.mockResolvedValue([]);

    const { generateMetadata } = await import("./page");
    await generateMetadata(params("100%"));

    expect(mocks.getPostsBySeries).toHaveBeenCalledWith("100%");
  });
});
