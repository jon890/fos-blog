import { describe, expect, it } from "vitest";
import { listTopics } from "@/components/lists/archive";
import { sortByVisits, toHeroPosts, toHeroTopics } from "./home-posts";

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

  it("많이 읽은 글부터 놓고, 읽은 수가 같거나 없으면 받은 순서를 지킨다", () => {
    const posts = ["a", "b", "c", "d"].map((path) => ({ path }));
    const visits = new Map([
      ["c", 9],
      ["b", 3],
      ["d", 3],
    ]);
    expect(sortByVisits(posts, visits).map(({ path }) => path)).toEqual(["c", "b", "d", "a"]);
  });
});

describe("첫 화면 그림에 보낼 주제", () => {
  it("화면과 같은 이름과 주소를 쓰고, 표에 없는 폴더는 주제 목록의 그 자리로 보낸다", () => {
    const posts = ["AI/a.md", "AI/b.md", "java/c.md", "linux/d.md"].map((path) => ({ ...post(path), categories: [] }));
    expect(toHeroTopics(listTopics(posts)).map(({ label, href }) => [label, href])).toEqual([
      ["AI", "/category/ai"],
      ["Java", "/category/java"],
      ["그 밖의 글", "/categories#etc"],
    ]);
  });
});
