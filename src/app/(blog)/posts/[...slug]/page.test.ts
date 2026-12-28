import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MissingPage } from "@/app/missing-page";
import { InArticleAd } from "@/components/InArticleAd";
import { ArticleHeader } from "@/components/ArticleHeader";
import { ArticleJsonLd } from "@/components/JsonLd";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { VisitReporter } from "@/components/VisitReporter";
import { SITE } from "@/lib/site";

const mocks = vi.hoisted(() => ({
  getPost: vi.fn(),
  env: { NEXT_PUBLIC_SITE_URL: "https://example.com", NEXT_PUBLIC_GOOGLE_ADSENSE_ID: undefined as string | undefined },
  getSeriesNeighbors: vi.fn(),
}));

/** 화면이 돌려준 맨 바깥 조각에서 컴포넌트가 받은 값을 찾는다. */
function findProps<P>(page: ReactElement<{ children?: ReactNode }>, component: (props: P) => ReactNode): P | undefined {
  return Children.toArray(page.props.children).find(
    (child): child is ReactElement<P> => isValidElement(child) && child.type === component,
  )?.props;
}

const findReportedPathname = (page: ReactElement<{ children?: ReactNode }>) => findProps(page, VisitReporter)?.pathname;

// vitest node 환경에서 server-only 가드 우회
vi.mock("server-only", () => ({}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: vi.fn(() => ({
    post: {
      getPost: mocks.getPost,
      getSeriesNeighbors: mocks.getSeriesNeighbors,
      getRelatedPosts: async () => [],
    },
    visit: { getVisitCount: async () => 0 },
  })),
}));

vi.mock("@/env", () => ({ env: mocks.env }));

vi.mock("@/services", () => ({
  createGlossaryService: () => ({ getMatchableTerms: async () => [] }),
}));

vi.mock("@/lib/logger", () => ({
  default: { child: vi.fn().mockReturnValue({ warn: vi.fn(), error: vi.fn() }) },
}));

vi.mock("@/lib/moved-posts.json", () => ({
  default: { "ai/옛 글.md": "AI/RAG/새 글.md", "java/a.md": "java/b.md" },
}));

// 테스트 안에서 불러오면 모듈을 읽는 시간이 테스트 제한 시간에 포함된다.
import PostPage, { generateMetadata } from "./page";

const params = (slug: string[]) => ({ params: Promise.resolve({ slug }) });

describe("글 상세 generateMetadata", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("글이 없으면 색인을 막고 canonical 을 내지 않는다", async () => {
    mocks.getPost.mockResolvedValue(null);

    const metadata = await generateMetadata(params(["없는글.md"]));

    expect(metadata.robots).toEqual({ index: false, follow: false });
    expect(metadata.alternates).toBeNull();
  });

  // 조회 실패는 "없는 글"과 다르게 다뤄야 한다.
  // 이 catch 는 파싱·추출까지 덮으므로, DB 가 잠깐 흔들리는 동안
  // 살아 있는 글에 noindex 를 붙이면 프리렌더 캐시에 그대로 굳는다.
  it("조회가 실패하면 색인 여부를 단언하지 않는다", async () => {
    mocks.getPost.mockRejectedValue(new Error("db down"));

    const metadata = await generateMetadata(params(["오류.md"]));

    expect(metadata.robots).toBeUndefined();
  });

  it("정상 글에는 robots 를 붙이지 않는다", async () => {
    mocks.getPost.mockResolvedValue({
      content: "# 제목\n\n본문이다.",
      post: { title: "제목", createdAt: null, updatedAt: null, thumbnailUrl: null },
    });

    const metadata = await generateMetadata(params(["정상글.md"]));

    expect(metadata.robots).toBeUndefined();
  });

  it("공유 미리보기에 글 정보와 함께 사이트 이름과 언어를 넣는다", async () => {
    mocks.getPost.mockResolvedValue({
      content: "# 제목\n\n본문이다.",
      post: { title: "제목", createdAt: null, updatedAt: null, thumbnailUrl: null },
    });

    const metadata = await generateMetadata(params(["정상글.md"]));

    expect(metadata.openGraph).toMatchObject({ type: "article", title: "제목", siteName: SITE.name, locale: "ko_KR" });
  });

  // frontmatter 로 색인을 끈 글은 follow 를 유지해야 한다. 크롤러가 글 안의 링크를 따라가는 길은 막지 않는다.
  it("frontMatter.index === false 는 follow 를 유지한다", async () => {
    mocks.getPost.mockResolvedValue({
      content: "---\nindex: false\n---\n\n# 제목\n\n본문이다.",
      post: { title: "제목", createdAt: null, updatedAt: null, thumbnailUrl: null },
    });

    const metadata = await generateMetadata(params(["숨긴글.md"]));

    expect(metadata.robots).toEqual({ index: false, follow: true });
  });
});

describe("글 상세 페이지의 없는 글과 조회 실패", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("글이 없으면 404 로 응답하는 없는 주소 화면을 보인다", async () => {
    mocks.getPost.mockResolvedValue(null);

    await expect(PostPage(params(["없는글.md"]))).resolves.toMatchObject({ type: MissingPage });
  });

  // 404 로 바꾸면 살아 있는 글이 404 로 캐시되어 DB 가 복구된 뒤에도 남는다.
  it("DB 조회가 실패하면 404 로 바꾸지 않고 오류를 그대로 던진다", async () => {
    mocks.getPost.mockRejectedValue(new Error("db down"));

    await expect(PostPage(params(["살아있는글.md"]))).rejects.toThrow("db down");
  });
});

describe("글의 공유 이미지", () => {
  it.each([
    [
      "대표 그림이 없으면 제목으로 그린 이미지",
      null,
      `https://example.com/api/og/posts/AI/${encodeURIComponent("한글.md")}`,
    ],
    ["대표 그림이 있으면 그 그림", "https://example.com/thumb.jpg", "https://example.com/thumb.jpg"],
  ])("%s를 공유 미리보기와 구조화 데이터에 똑같이 넣는다", async (_name, thumbnailUrl, expected) => {
    mocks.getPost.mockResolvedValue({
      content: "# 제목\n\n본문이다.",
      post: { path: "AI/한글.md", title: "제목", category: "AI", thumbnailUrl, createdAt: null, updatedAt: null },
    });
    const slug = ["AI", encodeURIComponent("한글.md")];

    const metadata = await generateMetadata(params(slug));
    const page = await PostPage(params(slug));

    expect(metadata.openGraph).toMatchObject({ images: [{ url: expected }] });
    expect(findProps(page, ArticleJsonLd)?.imageUrl).toBe(expected);
  });
});

describe("글 중간의 광고", () => {
  /** 화면 안쪽 깊이 있는 본문 렌더러가 받은 광고 조각을 찾는다. */
  function findMiddleSlot(node: ReactNode): ReactNode {
    for (const child of Children.toArray(node)) {
      if (!isValidElement<{ children?: ReactNode; middleSlot?: ReactNode }>(child)) continue;
      if (child.type === MarkdownRenderer) return child.props.middleSlot;
      const found = findMiddleSlot(child.props.children);
      if (found) return found;
    }
    return undefined;
  }

  const renderPost = (path = "java/a.md") => {
    mocks.getPost.mockResolvedValue({
      content: "# 제목\n\n본문이다.",
      post: { path, title: "제목", category: path.split("/")[0], createdAt: null, updatedAt: null },
    });
    return PostPage(params(path.split("/")));
  };

  afterEach(() => {
    mocks.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID = undefined;
  });

  it("애드센스 번호가 있으면 글마다 새로 만드는 광고 자리를 본문에 넘긴다", async () => {
    mocks.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID = "ca-pub-fixture";

    expect(findMiddleSlot(await renderPost())).toMatchObject({
      type: InArticleAd,
      key: expect.stringContaining("java/a.md"),
      props: { clientId: "ca-pub-fixture" },
    });
  });

  it("목록에서 뺀 이력서 글에는 광고 자리를 넘기지 않는다", async () => {
    mocks.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID = "ca-pub-fixture";

    expect(findMiddleSlot(await renderPost("resume/a.md"))).toBeUndefined();
  });

  it("애드센스 번호가 없으면 광고 자리를 넘기지 않는다", async () => {
    expect(findMiddleSlot(await renderPost())).toBeUndefined();
  });
});

describe("글 머리의 시리즈 차례", () => {
  const readSeries = async () => {
    mocks.getPost.mockResolvedValue({
      content: "# 제목\n\n본문이다.",
      post: { path: "java/c.md", title: "제목", category: "java", series: "연재", seriesOrder: 3 },
    });
    const page = await PostPage(params(["java", "c.md"]));
    const article = Children.toArray(page.props.children).find(
      (child): child is ReactElement<{ children?: ReactNode }> => isValidElement(child) && child.type === "article",
    );
    return findProps(article!, ArticleHeader)?.series;
  };

  it("앞표지의 순서가 3이어도 보이는 두 편 가운데 둘째면 2/2 로 보인다", async () => {
    mocks.getSeriesNeighbors.mockResolvedValue({ prev: null, next: null, order: 2, total: 2 });

    expect(await readSeries()).toEqual({ name: "연재", order: 2, total: 2 });
  });

  it("시리즈에서 글의 차례를 찾지 못하면 맞지 않는 숫자 대신 시리즈 줄을 뺀다", async () => {
    mocks.getSeriesNeighbors.mockResolvedValue({ prev: null, next: null, order: null, total: 2 });

    expect(await readSeries()).toBeNull();
  });
});

describe("옮긴 글의 옛 주소", () => {
  const newUrl = `/posts/AI/RAG/${encodeURIComponent("새 글.md")}`;
  // Next 는 이동을 이 모양의 digest 로 알린다. 308 이 영구 이동이다.
  const redirectTo = (url: string) => ({ digest: `NEXT_REDIRECT;replace;${url};308;` });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each([
    ["인코딩된 한글 주소", ["AI", encodeURIComponent("옛 글.md")]],
    ["대소문자가 다른 주소", ["ai", encodeURIComponent("옛 글.MD")]],
  ])("%s로 열면 지금 주소로 영구 이동한다", async (_name, slug) => {
    mocks.getPost.mockResolvedValue(null);

    await expect(PostPage(params(slug))).rejects.toMatchObject(redirectTo(newUrl));
  });

  it("옛 주소에 글이 있으면 이동하지 않고 그 글을 보인다", async () => {
    mocks.getPost.mockResolvedValue({
      content: "# 제목\n\n본문이다.",
      post: { path: "java/a.md", title: "제목", category: "java", createdAt: null, updatedAt: null },
    });

    expect(findReportedPathname(await PostPage(params(["java", "a.md"])))).toBe("/posts/java/a.md");
  });

  // 영구 이동은 브라우저와 검색엔진이 오래 기억하므로 일시 장애에 답으로 내면 되돌리기 어렵다.
  it("DB 조회가 실패하면 표에 있는 주소라도 이동하지 않고 오류를 던진다", async () => {
    mocks.getPost.mockRejectedValue(new Error("db down"));

    await expect(PostPage(params(["java", "a.md"]))).rejects.toThrow("db down");
  });
});

describe("글 상세 페이지의 방문 알림", () => {
  it("주소의 대소문자가 글과 달라도 저장된 글의 주소로 방문을 알린다", async () => {
    mocks.getPost.mockResolvedValue({
      content: "# 제목\n\n본문이다.",
      post: { path: "Java/한글.md", title: "제목", category: "Java", createdAt: null, updatedAt: null },
    });

    const page = await PostPage(params(["java", encodeURIComponent("한글.md")]));

    expect(findReportedPathname(page)).toBe(`/posts/Java/${encodeURIComponent("한글.md")}`);
  });
});
