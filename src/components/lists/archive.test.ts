import { afterEach, describe, expect, it, vi } from "vitest";

import {
  listEtcFolders,
  listSubfolders,
  listTopics,
  originalFolderPath,
  postHref,
  postsInFolder,
  toArchivePost,
  toFolderPost,
  topicHref,
} from "./archive";
import { folderTitle, readFolderMetas, readmeBody } from "@/lib/folder-meta";

function post(path: string, categories: string[] = []) {
  const category = path.split("/")[0];
  return {
    path,
    category,
    categories: [category, ...categories],
    title: `${path} 제목`,
    createdAt: new Date("2026-01-01"),
  };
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

const metas = readFolderMetas([
  { path: "AI/RAG", readme: "---\ntitle: 문서 검색\ndescription: 답의 근거를 찾는 방법\n---\n\n# RAG\n" },
  { path: "ai/rag/eval", readme: "---\ntitle: 평가\n---\n" },
  { path: "java", readme: "# Java\n" },
]);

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

  it("폴더 이름에 대문자가 있어도 주제 링크는 canonical 과 같은 소문자 주소다", () => {
    expect(topicHref("AI")).toBe("/category/ai");
    expect(listTopics(posts).map(({ href }) => href)).toEqual([
      "/category/ai",
      "/category/database",
      "/categories#etc",
    ]);
  });

  it("첫 폴더의 대소문자만 다른 글은 한 주제로 세고, 글 수가 같은 주제는 이름 순서로 놓는다", () => {
    const mixed = [post("java/gc.md"), post("AI/a.md"), post("ai/b.md"), post("database/c.md")];
    expect(listTopics(mixed).map(({ key, count }) => [key, count])).toEqual([
      ["AI", 2],
      ["database", 1],
      ["java", 1],
    ]);
  });

  it("묶인 폴더마다 자기 화면의 주소와 글 수를 갖는다", () => {
    expect(listEtcFolders(posts)).toEqual([
      { name: "linux", href: "/category/linux", count: 2 },
      { name: "AIOps", href: "/category/aiops", count: 1 },
      { name: "network", href: "/category/network", count: 1 },
    ]);
  });

  it("모든 폴더가 표에 있으면 그 밖의 글을 만들지 않는다", () => {
    expect(listTopics([post("java/gc.md")]).map(({ key }) => key)).toEqual(["java"]);
  });
});

describe("하위 폴더", () => {
  it("바로 아래 폴더만 고르고, 글 수가 그 폴더 화면의 글 수와 같다", () => {
    expect(listSubfolders(posts, "ai", metas)).toEqual([
      {
        name: "문서 검색",
        description: "답의 근거를 찾는 방법",
        href: "/category/ai/rag",
        count: pathsOf("AI/RAG").length,
        folders: ["평가"],
        latestTitle: "AI/RAG/chunk.md 제목",
      },
    ]);
    expect(listSubfolders(posts, "AI/RAG", metas).map(({ name }) => name)).toEqual(["평가"]);
  });

  it("폴더마다 안에 든 폴더의 글까지 견줘 가장 최근 글의 제목을 보인다", () => {
    const older = { ...post("AI/RAG/chunk.md"), createdAt: new Date("2026-01-01") };
    const newer = { ...post("AI/RAG/eval/recall.md"), createdAt: new Date("2026-03-01") };
    expect(listSubfolders([older, newer], "AI", metas)[0].latestTitle).toBe(newer.title);
  });

  it("주소에 쓸 수 없는 글자가 든 폴더 이름을 인코딩한다", () => {
    expect(listSubfolders([post("java/C# 비교/a.md")], "java", metas)[0].href).toBe(
      `/category/java/${encodeURIComponent("c# 비교")}`,
    );
  });
});

describe("폴더의 이름과 설명", () => {
  it("README 앞표지에 이름이 없으면 폴더 이름을 그대로 보인다", () => {
    expect(folderTitle("java", metas)).toBe("java");
    expect(folderTitle("java/spring", metas)).toBe("spring");
  });

  it("README 에 앞표지와 제목만 있으면 보일 본문이 없다고 본다", () => {
    expect(readmeBody("---\ntitle: 평가\n---\n\n# 평가\n")).toBe("");
    expect(readmeBody(null)).toBe("");
    expect(readmeBody("# 평가\n\n- [글](./a.md)\n")).toBe("- [글](./a.md)");
  });

  it("폴더를 글이 많은 순서로 보인다", () => {
    const rows = [post("java/a/1.md"), post("java/b/1.md"), post("java/b/2.md")];
    expect(listSubfolders(rows, "java", metas).map(({ name }) => name)).toEqual(["b", "a"]);
  });
});

describe("폴더 화면의 글 한 줄", () => {
  it("하위 폴더의 글에는 그 폴더 이름을 붙이고, 바로 든 글은 비워 둔다", () => {
    expect(toFolderPost(post("AI/RAG/eval/recall.md"), "ai", metas).folder).toBe("문서 검색");
    expect(toFolderPost(post("AI/RAG/eval/recall.md"), "AI/RAG", metas).folder).toBe("평가");
    expect(toFolderPost(post("AI/intro.md"), "AI", metas).folder).toBe("");
  });

  it("다른 폴더에서 온 글은 주제 이름을 보이도록 비우지 않고 뺀다", () => {
    expect(toFolderPost(post("database/mysql/index.md", ["AI"]), "AI", metas)).not.toHaveProperty("folder");
  });
});

describe("폴더의 원래 표기", () => {
  it("주소가 소문자여도 글 경로에 적힌 표기를 돌려준다", () => {
    expect(originalFolderPath(posts, "ai/rag/eval")).toBe("AI/RAG/eval");
    expect(originalFolderPath(posts, "aiops")).toBe("AIOps");
  });

  it("폴더에 글이 없고 다른 글이 분류로만 적었으면 그 표기를 돌려준다", () => {
    expect(originalFolderPath([post("java/a.md", ["Study/RAG"])], "study/rag")).toBe("Study/RAG");
  });

  it("글이 없는 폴더는 받은 값을 그대로 돌려준다", () => {
    expect(originalFolderPath(posts, "empty/folder")).toBe("empty/folder");
  });
});

describe("목록에 보낼 값", () => {
  it("글 경로에 한글이나 기호가 있으면 주소에 쓸 수 있게 바꾼다", () => {
    expect(postHref("java/동시성 #1.md")).toBe("/posts/java/%EB%8F%99%EC%8B%9C%EC%84%B1%20%231.md");
  });

  it("쓴 날짜를 한국 시간의 날짜로 바꾼다", () => {
    const createdAt = new Date("2026-11-30T15:30:00.000Z");
    expect(toArchivePost({ path: "a/b.md", title: "글", createdAt })).toEqual({
      path: "a/b.md",
      title: "글",
      date: "2026-12-01",
    });
  });

  describe("새 글 표시", () => {
    afterEach(() => vi.useRealTimers());

    it("쓴 지 7일이 안 된 글에만 붙이고, 폴더 화면의 글도 같다", () => {
      vi.useFakeTimers({ now: new Date("2026-12-28T03:00:00.000Z") });
      const fresh = { ...post("AI/new.md"), createdAt: new Date("2026-12-21T03:00:01.000Z") };
      const old = { ...post("AI/old.md"), createdAt: new Date("2026-12-21T03:00:00.000Z") };

      expect([fresh, old].map(toArchivePost).map(({ isNew }) => isNew)).toEqual([true, undefined]);
      expect(toFolderPost(fresh, "AI", metas).isNew).toBe(true);
      expect(toFolderPost(old, "AI", metas)).not.toHaveProperty("isNew");
    });
  });
});
