import { describe, expect, it } from "vitest";

import { blockedProblems, bodyText, duplicateProblems, isAllowed, pageProblems, readPage } from "./check_site.mts";

const SITE = "https://blog.example.com";
const ARTICLE = {
  "@type": "Article",
  headline: "제목",
  datePublished: "2026-01-01",
  dateModified: "2026-01-02",
  author: { "@type": "Person" },
  image: [`${SITE}/og.png`],
};

function html({ head = "", body = "가".repeat(300), article = ARTICLE as object } = {}) {
  return `<html><head><title>제목 &amp; 이름</title><meta name="description" content="설명"/>
<link rel="canonical" href="${SITE}/posts/a.md"/>${head}
<script type="application/ld+json">${JSON.stringify(article)}</script></head>
<body><nav>메뉴</nav><main><h1>제목</h1><p>${body}</p></main></body></html>`;
}

const checksOf = (text: string, status = 200) =>
  pageProblems(readPage(`${SITE}/posts/a.md`, status, null, text)).map(({ check }) => check);

describe("robots.txt 읽기", () => {
  const robots =
    "User-Agent: *\nAllow: /\nAllow: /api/og/\nDisallow: /api/\nDisallow: /_next/\n\nUser-agent: Yeti\nDisallow: /\n";

  it("더 긴 규칙이 이겨 막힌 폴더 안에서 허용한 폴더는 읽을 수 있다", () => {
    expect(isAllowed(robots, "Googlebot", "/posts/a.md")).toBe(true);
    expect(isAllowed(robots, "Googlebot", "/_next/static/a.js")).toBe(false);
    expect(isAllowed(robots, "Googlebot", "/api/og/a")).toBe(true);
    expect(isAllowed(robots, "Googlebot", "/api/visit")).toBe(false);
  });

  it("봇 이름으로 적은 규칙이 있으면 모두에게 적은 규칙을 쓰지 않는다", () => {
    expect(isAllowed(robots, "Yeti", "/posts/a.md")).toBe(false);
  });

  it("별표와 끝 표시를 규칙으로 읽는다", () => {
    expect(isAllowed("User-agent: *\nDisallow: /*.pdf$", "bingbot", "/a/b.pdf")).toBe(false);
    expect(isAllowed("User-agent: *\nDisallow: /*.pdf$", "bingbot", "/a/b.pdf?x=1")).toBe(true);
  });
});

it("sitemap 에 있는 글 하나만 막아도 막힌 봇과 함께 알린다", () => {
  const robots = "User-agent: *\nDisallow: /posts/blocked.md\n\nUser-agent: Yeti\nAllow: /\n";
  const found = blockedProblems(robots, [`${SITE}/posts/a.md`, `${SITE}/posts/blocked.md`]);
  expect(found.map(({ url }) => url)).toEqual([`${SITE}/posts/blocked.md`]);
  expect(found[0].why).toContain("Googlebot");
  expect(found[0].why).not.toContain("Yeti");
});

describe("화면 하나의 문제", () => {
  it("문제가 없는 글은 아무것도 알리지 않는다", () => {
    expect(checksOf(html())).toEqual([]);
  });

  it("sitemap 에 있는데 색인을 막은 화면을 알린다", () => {
    expect(checksOf(html({ head: '<meta name="robots" content="noindex, follow"/>' }))).toEqual(["noindex"]);
  });

  it("메타 태그가 없어도 응답 헤더가 색인을 막으면 알린다", () => {
    const page = readPage(`${SITE}/posts/a.md`, 200, null, html(), "noindex, nofollow");
    expect(pageProblems(page).map(({ check }) => check)).toEqual(["noindex"]);
  });

  it("열리지 않는 주소는 응답 코드만 알리고 본문을 따지지 않는다", () => {
    expect(checksOf("", 404)).toEqual(["status"]);
  });

  it("공유 이미지가 빈 배열인 글을 알린다", () => {
    expect(checksOf(html({ article: { ...ARTICLE, image: [] } }))).toEqual(["json-ld"]);
  });

  it("메뉴만 있고 본문이 없는 화면을 알린다", () => {
    expect(checksOf(html({ body: "" }))).toEqual(["body"]);
  });

  it("검색 결과의 설명에 메일 주소가 나가는 화면을 알린다", () => {
    const page = { ...readPage(`${SITE}/posts/a.md`, 200, null, html()), description: "연락처 me@example.com" };
    expect(pageProblems(page).map(({ check }) => check)).toEqual(["description"]);
  });

  it("한글 주소는 인코딩이 달라도 같은 canonical 로 본다", () => {
    const text = html().replace("/posts/a.md", "/posts/분산.md");
    expect(pageProblems(readPage(`${SITE}/posts/${encodeURIComponent("분산.md")}`, 200, null, text))).toEqual([]);
  });
});

it("스크립트의 글자는 본문으로 세지 않는다", () => {
  expect(bodyText("<main><script>const a = 1</script><p>본문</p></main>")).toBe("본문");
});

it("제목이 같은 화면들을 한 건으로 묶어 알린다", () => {
  const pages = ["a", "b"].map((name) => ({
    ...readPage(`${SITE}/posts/${name}.md`, 200, null, html()),
    description: name,
  }));
  expect(duplicateProblems(pages).map(({ check }) => check)).toEqual(["중복 title"]);
});
