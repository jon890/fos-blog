import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  posts: [] as Array<Record<string, unknown>>,
  visits: [] as Array<{ path: string; visitCount: number }>,
  series: [] as unknown[],
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: () => ({
    post: {
      getActivePostCount: async () => mocks.posts.length,
      getRecentActiveLite: async ({ limit }: { limit: number }) => mocks.posts.slice(0, limit),
      getPostsByPaths: async (paths: string[]) =>
        mocks.posts.filter(({ path }) => paths.includes(path as string)).map((post) => ({ thumbnailUrl: null, ...post })),
      getAllSeries: async () => mocks.series,
    },
    visit: {
      getPopularPostPathsTotal: async () => mocks.visits.length,
      getPopularPostPathsOffset: async ({ limit }: { limit: number }) => mocks.visits.slice(0, limit),
    },
  }),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import HomePage from "@/app/(blog)/page";

const createPosts = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    title: `글 ${index}`,
    path: `${index % 2 ? "java" : "database"}/${index}.md`,
    slug: `${index}`,
    category: index % 2 ? "java" : "database",
    description: `요약 ${index}`,
    createdAt: new Date(Date.UTC(2026, 11, 20) - index * 86_400_000),
  }));

const renderHome = async () => renderToStaticMarkup(await HomePage());

describe("홈", () => {
  beforeEach(() => {
    mocks.posts = createPosts(20);
    mocks.visits = [];
    mocks.series = [];
  });

  it("자바스크립트 없이도 새로 쓴 글 여덟 편과 주제로 가는 링크가 있다", async () => {
    const html = await renderHome();
    for (let index = 0; index < 8; index++) expect(html).toContain(`href="/posts/${mocks.posts[index].path}"`);
    expect(html).not.toContain(`href="/posts/${mocks.posts[8].path}"`);
    expect(html).toContain('href="/category/database"');
    expect(html).toContain('href="/category/java"');
  });

  it("글 수가 바뀌면 문구의 글 수와 페이지 수가 바뀐다", async () => {
    const few = await renderHome();
    expect(few).toContain("글 20편 모두 보기");
    expect(few).toContain("페이지 두 장이면 찾습니다");
    mocks.posts = createPosts(65);
    const many = await renderHome();
    expect(many).toContain("글 65편 모두 보기");
    expect(many).toContain("페이지 세 장이면 찾습니다");
  });

  it("많이 읽은 글에는 지금 있는 글만 읽은 순서로 넣는다", async () => {
    mocks.visits = [
      { path: "/", visitCount: 900 },
      { path: "java/19.md", visitCount: 30 },
      { path: "java/지운-글.md", visitCount: 20 },
      { path: "database/18.md", visitCount: 10 },
    ];
    const html = await renderHome();
    const popular = html.slice(html.indexOf("많이 읽은 글")).split("</ol>")[0];
    expect([...popular.matchAll(/href="([^"]+)"/g)].map(([, href]) => href)).toEqual([
      "/posts/java/19.md",
      "/posts/database/18.md",
    ]);
  });

  it("대표 그림이 있는 글은 그 그림을 보인다", async () => {
    mocks.posts[0] = { ...mocks.posts[0], thumbnailUrl: "https://raw.githubusercontent.com/a/b/main/c.png" };
    const html = await renderHome();
    expect(html.match(/<img/g)).toHaveLength(1);
    expect(html).toContain("c.png");
  });

  it("시리즈는 시리즈 화면으로 가고, 설명이 없는 시리즈는 글 수만 보인다", async () => {
    mocks.series = [{ name: "새 시리즈", postCount: 3, latestUpdatedAt: null, firstPost: { ...mocks.posts[0] } }];
    const html = await renderHome();
    expect(html).toContain(`href="/series/${encodeURIComponent("새 시리즈")}"`);
    expect(html).toContain("모두 3편");
  });

  it("글이 0편이면 빈 구역 없이 안내를 보인다", async () => {
    mocks.posts = [];
    const html = await renderHome();
    expect(html).toContain("아직 등록된 글이 없습니다.");
    expect(html).not.toContain("0편");
    expect(html).not.toContain("많이 읽은 글");
    expect(html).not.toContain("순서대로 읽는 시리즈");
  });
});
