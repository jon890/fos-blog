// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PostItem } from "./PostsInfiniteList";
import { PostsInfiniteList } from "./PostsInfiniteList";

vi.mock("./lists/PostArt", () => ({
  PostArt: ({ thumbnailUrl }: { thumbnailUrl?: string | null }) => (
    <span data-testid="art" data-thumbnail-url={thumbnailUrl ?? ""} />
  ),
}));

vi.mock("./lists/PostRowSkeleton", () => ({
  PostRowSkeleton: () => <div data-testid="skeleton" />,
}));

vi.mock("./BackToTopButton", () => ({
  BackToTopButton: () => <button type="button">맨 위로</button>,
}));

class IntersectionObserverMock {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds = [];

  constructor(_callback: IntersectionObserverCallback) {}

  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
  takeRecords = () => [];
}

function createItem(id: number): PostItem {
  return {
    title: `글 ${id}`,
    path: `AI/post-${id}.md`,
    slug: `AI/post-${id}`,
    category: "AI",
    createdAt: new Date(`2026-08-0${id}T00:00:00.000Z`),
    visitCount: id * 10,
    isNew: false,
  };
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", IntersectionObserverMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

/** 줄마다 순위와 제목을 읽는다. */
function listedRows() {
  return screen
    .queryAllByRole("listitem")
    .map((item) => `${item.firstElementChild?.textContent} ${item.querySelector("h3")?.textContent}`);
}

function renderList() {
  return render(<PostsInfiniteList initialItems={[createItem(1)]} initialOffset={1} initialHasMore />);
}

describe("PostsInfiniteList", () => {
  it("처음 글과 이어 불러온 글을 순위와 조회수가 있는 행으로 잇는다", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ items: [createItem(2)], nextOffset: 2, hasMore: false }),
    });
    vi.stubGlobal("fetch", fetchMock);
    renderList();
    expect(listedRows()).toEqual(["1위 글 1"]);

    fireEvent.click(screen.getByRole("button", { name: "더 보기" }));

    await waitFor(() => expect(listedRows()).toEqual(["1위 글 1", "2위 글 2"]));
    expect(screen.getByText("20번 읽음")).toBeTruthy();
    expect(screen.getByRole("link", { name: /글 2/ }).getAttribute("href")).toBe("/posts/AI/post-2.md");
    expect(fetchMock).toHaveBeenCalledWith("/api/posts/popular?limit=10&offset=1");
  });

  it("새 글 배지는 서버가 정한 값만 따르고 브라우저의 시각을 보지 않는다", () => {
    const items = [
      { ...createItem(1), createdAt: new Date(), isNew: false },
      { ...createItem(2), isNew: true },
    ];
    render(<PostsInfiniteList initialItems={items} initialOffset={2} initialHasMore={false} />);
    expect(screen.getByText("새 글").closest("a")?.getAttribute("href")).toBe("/posts/AI/post-2.md");
  });

  it("이어 불러온 글도 수정일이 작성일과 다르면 함께 보인다", async () => {
    const item = { ...createItem(2), updatedAt: new Date("2026-12-28T00:00:00.000Z") };
    // API 응답의 날짜는 문자열로 온다.
    const items = JSON.parse(JSON.stringify([item]));
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, json: async () => ({ items, nextOffset: 2, hasMore: false }) }),
    );
    renderList();

    fireEvent.click(screen.getByRole("button", { name: "더 보기" }));

    const updated = await screen.findByText("2026년 12월 28일");
    expect(updated.parentElement?.textContent).toBe("2026년 12월 28일 수정");
  });

  it("불러오는 동안 자리 세 개를 보인다", () => {
    vi.stubGlobal("fetch", vi.fn().mockImplementation(() => new Promise(() => {})));
    renderList();

    fireEvent.click(screen.getByRole("button", { name: "더 보기" }));

    expect(screen.getAllByTestId("skeleton")).toHaveLength(3);
  });

  it("요청 실패 뒤 재시도하고 완료 안내를 표시한다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ items: [createItem(2)], nextOffset: 2, hasMore: false }),
      });
    vi.stubGlobal("fetch", fetchMock);
    renderList();

    fireEvent.click(screen.getByRole("button", { name: "더 보기" }));
    fireEvent.click(await screen.findByRole("button", { name: "재시도" }));

    await waitFor(() => expect(listedRows()).toHaveLength(2));
    expect(screen.getByRole("status").textContent).toContain("더 이상 글이 없습니다.");
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/posts/popular?limit=10&offset=1",
      "/api/posts/popular?limit=10&offset=1",
    ]);
  });

  it("다음 쪽에 이미 표시한 글이 섞여 와도 한 번만 표시한다", async () => {
    // 인기 목록은 offset 으로 넘기므로 그사이 순위가 바뀌면 앞쪽 글이 다시 온다.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          items: [createItem(1), createItem(2)],
          nextOffset: 3,
          hasMore: false,
        }),
      }),
    );
    renderList();

    fireEvent.click(screen.getByRole("button", { name: "더 보기" }));

    await screen.findByText("글 2");
    expect(listedRows()).toEqual(["1위 글 1", "2위 글 2"]);
  });

  it("스크롤 감지와 버튼 클릭이 겹쳐도 다음 쪽을 한 번만 요청한다", () => {
    let intersect = () => {};
    vi.stubGlobal(
      "IntersectionObserver",
      class extends IntersectionObserverMock {
        constructor(callback: IntersectionObserverCallback) {
          super(callback);
          intersect = () =>
            callback(
              [{ isIntersecting: true } as IntersectionObserverEntry],
              this as unknown as IntersectionObserver,
            );
        }
      },
    );
    const fetchMock = vi.fn(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetchMock);
    renderList();

    // 화면을 다시 그리기 전에 두 입력이 이어서 온다.
    act(() => {
      intersect();
      screen.getByRole("button", { name: "더 보기" }).click();
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
