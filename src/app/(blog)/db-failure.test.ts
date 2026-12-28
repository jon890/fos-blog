import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbError = new Error("DB down");

const mocks = vi.hoisted(() => ({ query: vi.fn() }));

// 어떤 조회를 부르든 이름과 함께 같은 mock 으로 보낸다. 화면이 조회를 바꿔도 이 테스트는 그대로 쓴다.
const repository = new Proxy(
  {},
  {
    get:
      (_target, method) =>
      (...args: unknown[]) =>
        mocks.query(method, ...args),
  },
);

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: vi.fn(() => new Proxy({}, { get: () => repository })),
}));

vi.mock("@/services", () => ({
  createGlossaryService: () => repository,
  createDefaultRSSService: () => repository,
}));

vi.mock("@/services/StatsService", () => ({
  createDefaultStatsService: () => repository,
}));

vi.mock("@/services/GitHubProfileService", () => ({
  fetchGitHubProfile: vi.fn(async () => ({})),
}));

vi.mock("@/env", () => ({
  env: { NEXT_PUBLIC_SITE_URL: "https://example.com" },
}));

vi.mock("@/lib/logger", () => ({
  default: { child: () => ({ warn: vi.fn(), error: vi.fn() }) },
}));

vi.mock("server-only", () => ({}));

import CategoriesOgImage from "@/app/categories/opengraph-image";
import { GET as rssRoute } from "@/app/rss.xml/route";
import AboutPage from "./about/page";
import CategoriesPage from "./categories/page";
import { generateStaticParams as categoryStaticParams } from "./category/[...path]/page";
import GlossaryPage, { generateMetadata as glossaryMetadata } from "./glossary/page";
import HomePage from "./page";
import { generateStaticParams as postStaticParams } from "./posts/[...slug]/page";
import PostsLatestPage from "./posts/latest/page";
import PostsPopularPage from "./posts/popular/page";
import SeriesIndexPage from "./series/page";

const screens: Array<[name: string, render: () => Promise<unknown>]> = [
  ["홈", HomePage],
  ["최신 글", PostsLatestPage],
  ["인기 글", PostsPopularPage],
  ["카테고리 목록", CategoriesPage],
  ["시리즈 목록", SeriesIndexPage],
  ["용어 사전", GlossaryPage],
  ["소개", AboutPage],
  ["RSS", rssRoute],
  ["카테고리 공유 이미지", CategoriesOgImage],
];

describe("DB 조회가 실패했을 때의 공개 화면", () => {
  beforeEach(() => {
    mocks.query.mockReset().mockRejectedValue(dbError);
  });

  // 던져야 앞서 만든 화면이 계속 나간다. 빈 값으로 그리면 그 화면이 캐시에 들어간다.
  it.each(screens)("%s: 빈 화면을 만들지 않고 오류를 던진다", async (_name, render) => {
    await expect(render()).rejects.toBe(dbError);
  });

  it("홈: 인기 글 조회만 실패해도 인기 글이 빠진 화면을 만들지 않는다", async () => {
    mocks.query.mockImplementation(async (method: string) => {
      if (method.startsWith("getPopular")) throw dbError;
      return [];
    });

    await expect(HomePage()).rejects.toBe(dbError);
  });
});

describe("DB 없이 이미지를 빌드할 때의 공개 화면", () => {
  beforeEach(() => {
    mocks.query.mockReset().mockRejectedValue(dbError);
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each(screens)("%s: DB 를 조회하지 않아 빌드가 실패하지 않는다", async (_name, render) => {
    await render();

    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("용어 사전의 메타데이터도 DB 를 조회하지 않는다", async () => {
    await glossaryMetadata();

    expect(mocks.query).not.toHaveBeenCalled();
  });

  // 선언이 없으면 요청마다 새로 그리고, 경로를 돌려주면 조회하지 못한 글을 빌드가 미리 만든다.
  it.each([
    ["글 상세", postStaticParams],
    ["카테고리 상세", categoryStaticParams],
  ])("%s: 빈 경로 목록을 선언해 처음 요청할 때 만들고 캐시한다", (_name, generateStaticParams) => {
    expect(generateStaticParams()).toEqual([]);
  });
});
