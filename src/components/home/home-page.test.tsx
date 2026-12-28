import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  posts: [] as Array<Record<string, unknown>>,
  visits: [] as Array<{ path: string; visitCount: number }>,
  series: [] as unknown[],
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: () => ({
    post: {
      getAllPostsForList: async () => mocks.posts,
      getPostsByPaths: async (paths: string[]) =>
        // DB 는 넘긴 순서를 지키지 않는다.
        mocks.posts.filter(({ path }) => paths.includes(path as string)).reverse(),
      getAllSeries: async () => mocks.series,
      getCrossCategoryPosts: async () => [],
    },
    folder: {
      getFolderContents: async () => ({ folders: [], posts: [{}], readme: null }),
      getReadmeMentionSources: async () => [],
    },
    visit: {
      getPopularPostPathsTotal: async () => mocks.visits.length,
      getPopularPostPathsOffset: async ({ limit }: { limit: number }) => mocks.visits.slice(0, limit),
    },
  }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), notFound: vi.fn() }));

import FolderPage from "@/app/(blog)/category/[...path]/page";
import CategoriesPage from "@/app/(blog)/categories/page";
import HomePage from "@/app/(blog)/page";
import { VisitReporter } from "@/components/VisitReporter";
import { SITE } from "@/lib/site";

const createPosts = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    title: `글 ${index}`,
    path: `${index % 2 ? "java" : "database"}/${index}.md`,
    slug: `${index}`,
    category: index % 2 ? "java" : "database",
    categories: [index % 2 ? "java" : "database"],
    description: `요약 ${index}`,
    createdAt: new Date(Date.UTC(2026, 11, 20) - index * 86_400_000),
  }));

it("홈을 열면 홈의 방문을 알린다", async () => {
  mocks.posts = createPosts(1);
  const home = await HomePage();
  expect(home?.props.children).toContainEqual(<VisitReporter pathname="/" />);
});

const renderHome = async () => renderToStaticMarkup(await HomePage());

/** 새로 쓴 글 옆의 "주제" 칸에서 주소와 글 수를 읽는다. */
function readTopics(html: string) {
  const list = html.slice(html.indexOf(">주제</h2>")).split("</ul>")[0];
  return [...list.matchAll(/href="([^"]+)".*?(\d+)<span class="sr-only">편/g)].map(([, href, count]) => ({
    href,
    count: Number(count),
  }));
}

const listedPosts = (html: string) =>
  new Set([...html.matchAll(/href="(\/posts\/[^"]+\.md)"/g)].map(([, href]) => href));

async function renderFolder(folder: string) {
  return renderToStaticMarkup(await FolderPage({ params: Promise.resolve({ path: [folder] }) }));
}

describe("홈", () => {
  beforeEach(() => {
    mocks.posts = createPosts(20);
    mocks.visits = [];
    mocks.series = [];
  });
  afterEach(() => vi.useRealTimers());

  it("구조화 데이터의 설명이 사이트 설명과 같다", async () => {
    const html = await renderHome();
    const [, json] = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/) ?? [];
    expect(JSON.parse(json)).toMatchObject({ "@type": "WebSite", description: SITE.description });
  });

  it("자바스크립트 없이도 새로 쓴 글 여덟 편과 주제로 가는 링크가 있다", async () => {
    const html = await renderHome();
    for (let index = 0; index < 8; index++) expect(html).toContain(`href="/posts/${mocks.posts[index].path}"`);
    expect(html).not.toContain(`href="/posts/${mocks.posts[8].path}"`);
    const order = [...html.slice(html.indexOf("새로 쓴 글")).matchAll(/href="\/posts\/(\w+\/\d+\.md)"/g)];
    expect(order.map(([, path]) => path)).toEqual(mocks.posts.slice(0, 8).map(({ path }) => path));
    expect(html).toContain('href="/category/database"');
    expect(html).toContain('href="/category/java"');
  });

  it("고친 글은 새로 쓴 글에 작성일과 수정일을 함께 보이고 순서는 작성일을 따른다", async () => {
    mocks.posts[3] = { ...mocks.posts[3], updatedAt: new Date("2026-12-27T00:00:00Z") };
    const html = await renderHome();
    const recent = html.slice(html.indexOf("새로 쓴 글</h2>")).split("모두 보기")[0];
    expect(recent.match(/2026년 12월 27일<\/time> 수정/g)).toHaveLength(1);
    const order = [...recent.matchAll(/href="\/posts\/(\w+\/\d+\.md)"/g)].map(([, path]) => path);
    expect(order).toEqual(mocks.posts.slice(0, 8).map(({ path }) => path));
  });

  it("쓴 지 7일이 안 된 글에만 새 글 배지가 붙고, 방금 고친 오래된 글에는 붙지 않는다", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-28T00:00:00Z"), toFake: ["Date"] });
    const [first, second, ...rest] = mocks.posts;
    mocks.posts = [
      { ...first, createdAt: new Date("2026-12-27T00:00:00Z") },
      { ...second, createdAt: new Date("2026-12-22T00:00:00Z") },
      ...rest.map((post) => ({ ...post, updatedAt: new Date("2026-12-27T00:00:00Z") })),
    ];
    const html = await renderHome();
    const links = [...html.matchAll(/<a [^>]*href="\/posts\/([^"]+)"[^>]*>(.*?)<\/a>/g)];
    const badged = links.filter(([, , inner]) => inner.includes(">새 글</span>")).map(([, path]) => path);
    expect(badged).toEqual([first.path, second.path]);
  });

  it("여러 분류에 든 글과 표에 없는 폴더가 있어도 주제 옆의 글 수와 눌러서 나온 목록의 글 수가 같다", async () => {
    const add = (path: string, categories: string[]) => ({
      ...createPosts(1)[0],
      path,
      category: path.split("/")[0],
      categories,
    });
    mocks.posts = [
      add("AI/RAG/chunk.md", ["AI"]),
      add("ai/agent.md", ["ai"]),
      add("database/vector.md", ["database", "AI", "AI/RAG"]),
      add("database/lock.md", ["database", "java"]),
      add("java/gc.md", ["java", "linux"]),
      add("network/tcp.md", ["network", "linux"]),
      add("linux/io.md", ["linux"]),
    ];

    const topics = readTopics(await renderHome());
    expect(topics).toEqual([
      { href: "/category/ai", count: 3 },
      { href: "/category/database", count: 2 },
      { href: "/category/java", count: 2 },
      { href: "/categories#etc", count: 3 },
    ]);

    for (const { href, count } of topics.filter(({ href }) => href.startsWith("/category/"))) {
      const listed = listedPosts(await renderFolder(href.replace("/category/", "")));
      expect(listed.size, href).toBe(count);
    }

    // "그 밖의 글" 은 묶인 폴더를 나열한다. 두 폴더에 나오는 글도 한 편으로 센다.
    const etc = renderToStaticMarkup(await CategoriesPage()).split('id="etc"')[1];
    const folders = [...etc.matchAll(/href="\/category\/([^"]+)"/g)].map(([, folder]) => folder);
    const listed = await Promise.all(folders.map(async (folder) => [...listedPosts(await renderFolder(folder))]));
    expect(new Set(listed.flat()).size).toBe(topics.at(-1)?.count);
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
