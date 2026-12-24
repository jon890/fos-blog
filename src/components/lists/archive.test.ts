import { describe, expect, it } from "vitest";

import { listEtcFolders, listSubfolders, listTopics, postsInFolder, toArchivePost } from "./archive";

function post(path: string, categories: string[] = []) {
  const category = path.split("/")[0];
  return { path, category, categories: [category, ...categories] };
}

const posts = [
  post("AI/intro.md"),
  post("AI/RAG/chunk.md"),
  post("AI/RAG/eval/recall.md"),
  post("AIOps/alert.md"),
  post("database/mysql/index.md", ["AI", "AI/RAG"]),
  post("database/lock.md"),
  post("network/tcp.md", ["linux"]),
  post("linux/io.md"),
];

const pathsOf = (folder: string) => postsInFolder(posts, folder).map(({ path }) => path);

describe("폴더의 글", () => {
  it("하위 폴더의 글과 그 폴더를 분류로 적은 다른 폴더의 글까지 모두 고른다", () => {
    expect(pathsOf("AI")).toEqual([
      "AI/intro.md",
      "AI/RAG/chunk.md",
      "AI/RAG/eval/recall.md",
      "database/mysql/index.md",
    ]);
  });

  it("주소가 소문자여도 같은 글을 고르고, 이름이 앞부분만 같은 폴더의 글은 뺀다", () => {
    expect(pathsOf("ai")).toEqual(pathsOf("AI"));
    expect(pathsOf("ai")).not.toContain("AIOps/alert.md");
  });

  it("하위 폴더도 자기 폴더와 분류로 적은 글을 함께 고른다", () => {
    expect(pathsOf("AI/RAG")).toEqual(["AI/RAG/chunk.md", "AI/RAG/eval/recall.md", "database/mysql/index.md"]);
  });
});

describe("주제", () => {
  it("주제마다 적는 글 수가 그 주제 화면에 나오는 글 수와 같다", () => {
    const topics = listTopics(posts).filter(({ key }) => key !== "etc");
    expect(topics.map(({ key }) => key)).toEqual(["AI", "database"]);
    for (const { href, count } of topics) {
      expect(count).toBe(postsInFolder(posts, decodeURIComponent(href.replace("/category/", ""))).length);
    }
  });

  it("표에 없는 폴더는 그 밖의 글로 묶어 끝에 두고, 누르면 주제 목록의 그 자리로 간다", () => {
    const etc = listTopics(posts).at(-1);
    expect(etc).toMatchObject({ key: "etc", name: "그 밖의 글", href: "/categories#etc" });
    // network 의 글이 linux 에도 나오지만 한 편으로 센다.
    expect(etc?.count).toBe(3);
  });

  it("묶인 폴더마다 자기 화면의 주소와 글 수를 갖는다", () => {
    expect(listEtcFolders(posts)).toEqual([
      { name: "linux", href: "/category/linux", count: 2 },
      { name: "AIOps", href: "/category/AIOps", count: 1 },
      { name: "network", href: "/category/network", count: 1 },
    ]);
  });

  it("모든 폴더가 표에 있으면 그 밖의 글을 만들지 않는다", () => {
    expect(listTopics([post("java/gc.md")]).map(({ key }) => key)).toEqual(["java"]);
  });
});

describe("하위 폴더", () => {
  it("바로 아래 폴더만 고르고, 글 수가 그 폴더 화면의 글 수와 같다", () => {
    expect(listSubfolders(posts, "ai")).toEqual([
      { name: "RAG", href: "/category/AI/RAG", count: pathsOf("AI/RAG").length },
    ]);
    expect(listSubfolders(posts, "AI/RAG").map(({ name }) => name)).toEqual(["eval"]);
  });

  it("주소에 쓸 수 없는 글자가 든 폴더 이름을 인코딩한다", () => {
    expect(listSubfolders([post("java/C# 비교/a.md")], "java")[0].href).toBe(
      `/category/java/${encodeURIComponent("C# 비교")}`,
    );
  });
});

describe("목록에 보낼 값", () => {
  it("쓴 날짜를 한국 시간의 날짜로 바꾼다", () => {
    const createdAt = new Date("2026-11-30T15:30:00.000Z");
    expect(toArchivePost({ path: "a/b.md", title: "글", createdAt })).toEqual({
      path: "a/b.md",
      title: "글",
      date: "2026-12-01",
    });
  });
});
