// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

const getRecentForFeedLite = vi.hoisted(() => vi.fn());
vi.mock("@/services", () => ({
  createDefaultRSSService: () => ({ getRecentForFeedLite }),
}));

import { GET } from "./route";

const post = {
  title: "글",
  path: "java/a.md",
  slug: "java/a.md",
  category: "java",
  description: "요약",
  createdAt: new Date("2026-01-05T06:30:00.000Z"),
};

async function readFeed() {
  const xml = await (await GET()).text();
  const feed = new DOMParser().parseFromString(xml, "application/xml");
  return {
    isBroken: feed.querySelector("parsererror") !== null,
    items: [...feed.querySelectorAll("item")].map((item) => ({
      title: item.querySelector("title")?.textContent,
      link: item.querySelector("link")?.textContent,
      description: item.querySelector("description")?.textContent,
    })),
  };
}

describe("RSS 구독 목록", () => {
  beforeEach(() => vi.clearAllMocks());

  it("제목이나 요약에 보이지 않는 제어 문자가 든 글이 있어도 구독 목록 전체를 읽을 수 있다", async () => {
    getRecentForFeedLite.mockResolvedValue([
      { ...post, title: "커넥션\b 풀", description: "앞\u0000뒤\u001b" },
      post,
    ]);

    const { isBroken, items } = await readFeed();

    expect(isBroken).toBe(false);
    expect(items.map(({ title, description }) => [title, description])).toEqual([
      ["커넥션 풀", "앞뒤"],
      ["글", "요약"],
    ]);
  });

  it.each([
    "COUNT(*) 가 느릴 때 user_id 인덱스를 본다",
    "~/.bashrc 와 `PATH` 를 정리한다",
    "1. 로 시작하는 요약",
  ])("저장한 요약의 기호를 지우지 않고 그대로 싣는다: %s", async (description) => {
    getRecentForFeedLite.mockResolvedValue([{ ...post, description }]);
    expect((await readFeed()).items[0].description).toBe(description);
  });

  it("300자를 넘는 요약만 자른다", async () => {
    getRecentForFeedLite.mockResolvedValue([
      { ...post, description: "가".repeat(300) },
      { ...post, description: "가".repeat(301) },
      { ...post, description: null },
    ]);
    expect((await readFeed()).items.map(({ description }) => description)).toEqual([
      "가".repeat(300),
      `${"가".repeat(300)}...`,
      "",
    ]);
  });

  it("제목과 주소에 특수 문자가 있어도 원래 제목과 열리는 주소를 싣는다", async () => {
    getRecentForFeedLite.mockResolvedValue([
      { ...post, title: `List<T> & "it's" ]]>`, path: "C#/100% it's & 정리?.md" },
    ]);

    const [item] = (await readFeed()).items;

    expect(item.title).toBe(`List<T> & "it's" ]]>`);
    expect(decodeURIComponent(new URL(item.link ?? "").pathname)).toBe("/posts/C#/100% it's & 정리?.md");
  });
});
