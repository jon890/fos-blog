import { describe, expect, it } from "vitest";
import { countTopics, postHref, sortByVisits, toHeroPosts, toHeroTopics, topicHref } from "./home-posts";

const post = (path: string, extra = {}) => ({
  title: `제목 ${path}`,
  path,
  category: path.split("/")[0],
  createdAt: new Date("2026-11-30T15:30:00.000Z"),
  ...extra,
});

describe("첫 화면 그림에 보낼 글", () => {
  it("요약과 본문이 있어도 제목, 주소, 주제, 날짜만 담는다", () => {
    const [heroPost] = toHeroPosts([post("AI/a.md", { description: "요약", content: "본문", slug: "a" })]);
    expect(heroPost).toEqual({ title: "제목 AI/a.md", href: "/posts/AI/a.md", topic: "AI", date: "2026-12-01" });
  });

  it("경로에 한글이나 기호가 있으면 주소에 쓸 수 있게 바꾼다", () => {
    expect(postHref("java/동시성 #1.md")).toBe("/posts/java/%EB%8F%99%EC%8B%9C%EC%84%B1%20%231.md");
  });

  it("많이 읽은 글부터 놓고, 읽은 수가 같거나 없으면 받은 순서를 지킨다", () => {
    const posts = ["a", "b", "c", "d"].map((path) => ({ path }));
    const visits = new Map([["c", 9], ["b", 3], ["d", 3]]);
    expect(sortByVisits(posts, visits).map(({ path }) => path)).toEqual(["c", "b", "d", "a"]);
  });
});

describe("홈의 주제", () => {
  const posts = ["linux/a.md", "http/b.md", "network/c.md", "java/d.md", "ai/e.md", "AI/f.md"].map((p) => post(p));

  it("글이 많은 순서로 세고, 표에 없는 폴더는 글이 더 많아도 끝에 묶는다", () => {
    expect(countTopics(posts)).toEqual([
      { key: "AI", count: 2 },
      { key: "java", count: 1 },
      { key: "etc", count: 3 },
    ]);
  });

  it("주제는 소문자 대표 주소로, 그 밖의 글은 주제 목록의 그 자리로 보낸다", () => {
    expect(topicHref("AI")).toBe("/category/ai");
    expect(topicHref("etc")).toBe("/categories#etc");
  });

  it("그림의 주제에 화면과 같은 이름을 쓴다", () => {
    expect(toHeroTopics(countTopics(posts)).map(({ label }) => label)).toEqual(["AI", "Java", "그 밖의 글"]);
  });

  it("글이 없으면 주제도 없다", () => {
    expect(countTopics([])).toEqual([]);
  });
});
