// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { listTopics, postsInFolder, toArchivePost } from "./archive";
import { PostArchive } from "./PostArchive";

const DEBOUNCE_MS = 300;

function row(path: string, title: string, createdAt: string) {
  const category = path.split("/")[0];
  return { path, title, category, categories: [category], createdAt: new Date(createdAt) };
}

const rows = [
  row("java/gc.md", "가비지 컬렉션", "2026-11-30T15:30:00.000Z"),
  row("database/mysql/pool.md", "커넥션 풀", "2026-11-30T14:30:00.000Z"),
  row("java/spring/tx.md", "트랜잭션과 커넥션", "2026-11-02T03:00:00.000Z"),
];

function response(paths: string[]) {
  return { ok: true, json: async () => ({ paths }) };
}

function renderArchive(folder?: string) {
  const posts = folder ? postsInFolder(rows, folder) : rows;
  return render(
    <PostArchive
      heading={<h1>목록</h1>}
      posts={posts.map(toArchivePost)}
      topics={listTopics(rows)}
      total={rows.length}
      current={folder === "java" ? "java" : "all"}
      intro={<p>소개 글</p>}
    />,
  );
}

function type(query: string) {
  fireEvent.change(screen.getByRole("searchbox", { name: "글 찾기" }), { target: { value: query } });
}

async function waitDebounce() {
  await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));
}

async function search(query: string) {
  type(query);
  await waitDebounce();
}

function listedPaths() {
  return screen
    .getAllByRole("link")
    .map((link) => link.getAttribute("href") ?? "")
    .filter((href) => href.startsWith("/posts/") && href.endsWith(".md"))
    .map((href) => href.replace("/posts/", ""));
}

beforeEach(() => {
  vi.useFakeTimers();
  window.history.replaceState(null, "", "/posts/latest");
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("달별 목록", () => {
  it("UTC 로는 같은 날인 글도 한국 시간의 달로 나눈다", () => {
    renderArchive();
    const months = screen.getAllByRole("heading", { level: 2 }).map((heading) => heading.textContent);
    expect(months).toEqual(["2026년 12월", "2026년 11월"]);
    const december = screen.getByRole("heading", { name: "2026년 12월" }).closest("section")!;
    expect(
      within(december)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(["1일가비지 컬렉션Java"]);
  });

  it("고른 주제 옆의 글 수와 목록의 글 수가 같다", () => {
    renderArchive("java");
    const current = within(screen.getByRole("navigation", { name: "주제" })).getByRole("link", { current: "page" });
    expect(current.textContent).toBe("Java2편");
    expect(listedPaths()).toEqual(["java/gc.md", "java/spring/tx.md"]);
  });

  it("글이 없으면 없다고 알린다", () => {
    render(<PostArchive heading={null} posts={[]} topics={[]} total={0} current="all" />);
    expect(screen.getByText("아직 등록된 글이 없습니다.")).toBeTruthy();
  });
});

describe("낱말로 찾기", () => {
  it("다른 주제의 글이 맞아도 고른 주제의 글만 보인다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(["database/mysql/pool.md", "java/spring/tx.md"])));
    renderArchive("java");
    await search("커넥션");

    expect(listedPaths()).toEqual(["java/spring/tx.md"]);
    expect(screen.getByRole("status").textContent).toBe("맞는 글 1편");
  });

  it("제목에서 찾은 낱말을 표시하고 소개 글은 숨긴다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(["database/mysql/pool.md"])));
    const { container } = renderArchive();
    await search("커넥션 풀");

    expect([...container.querySelectorAll("mark")].map((mark) => mark.textContent)).toEqual(["커넥션", "풀"]);
    expect(screen.queryByText("소개 글")).toBeNull();
  });

  it("정규식에 쓰는 기호를 쳐도 글자 그대로 찾아 표시한다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(["java/gc.md"])));
    const { container } = renderArchive();
    await search("C++ (");

    expect(listedPaths()).toEqual(["java/gc.md"]);
    expect(container.querySelector("mark")).toBeNull();
  });

  it("빠르게 이어 치면 마지막 낱말만 요청한다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response([]));
    vi.stubGlobal("fetch", fetchMock);
    renderArchive();
    type("커");
    await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS - 1));
    type("커넥션");
    await waitDebounce();

    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([`/api/search/paths?q=${encodeURIComponent("커넥션")}`]);
  });

  it("먼저 보낸 요청의 응답이 나중에 와도 마지막 낱말의 결과만 남는다", async () => {
    let resolveFirst: (value: unknown) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
        .mockResolvedValueOnce(response(["java/gc.md"])),
    );
    renderArchive();
    await search("커넥션");
    await search("가비지");
    await act(async () => resolveFirst(response(["database/mysql/pool.md"])));

    expect(listedPaths()).toEqual(["java/gc.md"]);
  });

  it("낱말을 지운 뒤에 온 응답은 버리고 모든 글을 다시 보인다", async () => {
    let resolveFirst: (value: unknown) => void = () => {};
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((resolve) => (resolveFirst = resolve))),
    );
    renderArchive();
    await search("커넥션");
    await search("");
    await act(async () => resolveFirst(response([])));

    expect(listedPaths()).toHaveLength(rows.length);
    expect(screen.getByText("소개 글")).toBeTruthy();
  });

  it("맞는 글이 없을 때만 없다고 알린다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([])));
    renderArchive();
    type("없는 낱말");
    expect(screen.queryByText(/맞는 글이 없습니다/)).toBeNull();
    expect(screen.getByRole("status").textContent).toBe("찾는 중입니다.");
    await waitDebounce();
    expect(screen.getByText(/맞는 글이 없습니다/)).toBeTruthy();
  });

  it("찾기에 실패하면 글이 없다고 하지 않고 다시 찾게 한다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({ ok: false, status: 500 })
        .mockResolvedValueOnce(response(["java/gc.md"])),
    );
    renderArchive();
    await search("가비지");
    expect(screen.getByRole("alert").textContent).toContain("글을 찾지 못했습니다");
    expect(screen.queryByText(/맞는 글/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "다시 찾기" }));
    await waitDebounce();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(listedPaths()).toEqual(["java/gc.md"]);
  });
});

describe("주소에 남는 낱말", () => {
  it("글을 읽고 돌아오면 찾던 낱말의 결과를 다시 보인다", async () => {
    window.history.replaceState(null, "", "/posts/latest?q=gc");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(["java/gc.md"])));
    renderArchive();
    await waitDebounce();

    expect(screen.getByRole<HTMLInputElement>("searchbox").value).toBe("gc");
    expect(listedPaths()).toEqual(["java/gc.md"]);
  });

  it("주제 링크가 찾던 낱말을 이어 가고, 낱말을 지우면 주소에서도 지운다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(["java/gc.md"])));
    renderArchive();
    await search("gc");
    expect(window.location.search).toBe("?q=gc");
    expect(screen.getByRole("link", { name: /^Java/ }).getAttribute("href")).toBe("/category/java?q=gc");

    type("");
    expect(window.location.search).toBe("");
    expect(screen.getByRole("link", { name: /^Java/ }).getAttribute("href")).toBe("/category/java");
  });
});

describe("주제별 보기와 날짜순 보기", () => {
  function renderFolder() {
    return render(
      <PostArchive
        heading={<h1>Java</h1>}
        posts={postsInFolder(rows, "java").map(toArchivePost)}
        topics={listTopics(rows)}
        total={rows.length}
        current="java"
        topicFolders={[{ name: "스프링", href: "/category/java/spring", count: 1 }]}
        currentHref="/category/java/spring/tx"
        guide={<p>주제별 소개</p>}
      />,
    );
  }
  const monthly = () => screen.getByText("2026년 12월").closest("section")!.parentElement!.parentElement!;

  it("소개 글이 있으면 날짜순 목록을 감춰 같은 글이 두 번 보이지 않게 한다", () => {
    renderFolder();
    expect(screen.getByText("주제별 소개")).toBeTruthy();
    expect(monthly().className).toContain("hidden");
    // 자바스크립트를 끈 방문자는 단추를 누를 수 없으므로 목록을 본다.
    expect(monthly().className).toContain("noscript:block");
  });

  it("날짜순을 고르면 소개 글 대신 모든 글을 보이고 고른 보기를 주소에 남긴다", () => {
    renderFolder();
    fireEvent.click(screen.getByRole("button", { name: "날짜순으로 모두 보기 2편" }));
    expect(screen.queryByText("주제별 소개")).toBeNull();
    expect(monthly().className).not.toContain("hidden");
    expect(window.location.search).toBe("?view=date");

    fireEvent.click(screen.getByRole("button", { name: "주제별로 보기" }));
    expect(screen.getByText("주제별 소개")).toBeTruthy();
    expect(window.location.search).toBe("");
  });

  it("날짜순으로 보다가 글을 읽고 돌아오면 날짜순 목록을 다시 보인다", () => {
    window.history.replaceState(null, "", "/category/java?view=date");
    renderFolder();
    expect(screen.queryByText("주제별 소개")).toBeNull();
  });

  it("낱말로 찾으면 보기를 고르는 단추를 숨기고 찾은 글을 보인다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response(["java/gc.md"])));
    renderFolder();
    await search("가비지");
    expect(screen.queryByRole("group", { name: "글 목록 보기" })).toBeNull();
    expect(monthly().className).not.toContain("hidden");
    expect(listedPaths()).toEqual(["java/gc.md"]);
  });

  it("옆 단의 지금 주제 아래에 폴더를 펴고, 더 안쪽 폴더의 화면에서도 든 폴더를 표시한다", () => {
    renderFolder();
    const folders = screen.getByRole("list", { name: "Java 폴더" });
    expect(
      within(folders)
        .getByRole("link", { name: /스프링/ })
        .getAttribute("aria-current"),
    ).toBe("true");
  });
});
