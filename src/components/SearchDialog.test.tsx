// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchDialog } from "./SearchDialog";

const push = vi.fn();
const router = { push };
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const DEBOUNCE_MS = 300;

function createResponse(...names: string[]) {
  return {
    ok: true,
    json: async () => ({
      results: names.map((name) => ({ title: name, path: `AI/${name}.md`, category: "AI" })),
    }),
  };
}

function type(query: string) {
  fireEvent.change(screen.getByRole("textbox"), { target: { value: query } });
}

async function waitDebounce() {
  await act(() => vi.advanceTimersByTimeAsync(DEBOUNCE_MS));
}

async function search(query: string) {
  type(query);
  await waitDebounce();
}

function selectedTitle() {
  return document.querySelector('[data-selected="true"]')?.textContent ?? null;
}

beforeEach(() => {
  vi.useFakeTimers();
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

describe("SearchDialog", () => {
  describe("늦게 온 응답", () => {
    it("먼저 보낸 검색의 응답이 나중에 와도 새 검색 결과를 덮지 않는다", async () => {
      let resolveFirst: (value: unknown) => void = () => {};
      vi.stubGlobal(
        "fetch",
        vi
          .fn()
          .mockImplementationOnce(() => new Promise((resolve) => (resolveFirst = resolve)))
          .mockResolvedValueOnce(createResponse("redis 글")),
      );
      render(<SearchDialog isOpen onClose={vi.fn()} />);

      await search("re");
      await search("redis");
      await act(async () => resolveFirst(createResponse("react 글")));

      expect(screen.queryByText("react 글")).toBeNull();
      expect(screen.getByText("redis 글")).toBeTruthy();
    });

    it("검색어를 지운 뒤에 온 응답은 표시하지 않는다", async () => {
      let resolveFirst: (value: unknown) => void = () => {};
      vi.stubGlobal(
        "fetch",
        vi.fn(() => new Promise((resolve) => (resolveFirst = resolve))),
      );
      const { container } = render(<SearchDialog isOpen onClose={vi.fn()} />);

      await search("react");
      await search("");
      await act(async () => resolveFirst(createResponse("react 글")));

      expect(screen.queryByText("react 글")).toBeNull();
      expect(container.ownerDocument.querySelector(".animate-spin")).toBeNull();
    });
  });

  it("검색어를 바꾸고 바로 Enter 를 눌러도 이전 검색 결과의 글로 이동하지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(createResponse("react 글", "react 둘째 글")));
    render(<SearchDialog isOpen onClose={vi.fn()} />);
    await search("react");

    type("redis");
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Enter" });
    expect(push).not.toHaveBeenCalled();

    // 선택이 없는 상태에서 위쪽 화살표는 마지막 결과를 고른다.
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "ArrowUp" });
    expect(selectedTitle()).toContain("react 둘째 글");
  });

  it("닫았다가 다시 열면 앞서 찾던 낱말이 골라져 있어 바로 새 낱말을 칠 수 있다", () => {
    const { rerender } = render(<SearchDialog isOpen onClose={vi.fn()} />);
    type("인덱스");
    rerender(<SearchDialog isOpen={false} onClose={vi.fn()} />);
    rerender(<SearchDialog isOpen onClose={vi.fn()} />);

    const input = screen.getByRole<HTMLInputElement>("textbox");
    expect(input.value).toBe("인덱스");
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
  });

  it("검색을 마치기 전에는 결과가 없다고 안내하지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(createResponse()));
    render(<SearchDialog isOpen onClose={vi.fn()} />);

    type("react");
    expect(screen.queryByText("검색 결과가 없습니다.")).toBeNull();
    await waitDebounce();
    expect(screen.getByText("검색 결과가 없습니다.")).toBeTruthy();

    type("react 훅");
    expect(screen.queryByText("검색 결과가 없습니다.")).toBeNull();
  });

  it("검색에 실패한 뒤 앞서 찾은 검색어로 돌아가도 찾는 동안 결과가 없다고 안내하지 않는다", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(createResponse("react 글"))
        .mockResolvedValueOnce({ ok: false, status: 500 })
        .mockImplementationOnce(() => new Promise(() => {})),
    );
    render(<SearchDialog isOpen onClose={vi.fn()} />);

    await search("react");
    await search("react 훅");
    expect(screen.getByText(/검색 중 오류가 발생했습니다/)).toBeTruthy();
    await search("react");

    expect(screen.queryByText("검색 결과가 없습니다.")).toBeNull();
  });

  it("머리글 안에서 열어도 배경이 화면 전체를 덮도록 body 바로 아래에 그린다", () => {
    // 머리글의 backdrop-filter 가 fixed 요소의 기준이 되어, 안에 그리면 배경이 머리글만 덮는다.
    render(
      <header>
        <SearchDialog isOpen onClose={vi.fn()} />
      </header>,
    );

    expect(screen.getByRole("textbox").closest("header")).toBeNull();
  });

  describe("버튼에 포커스가 있을 때의 Enter", () => {
    beforeEach(async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(createResponse("첫째 글", "둘째 글")));
    });

    it("Tab 으로 옮긴 결과를 연다", async () => {
      render(<SearchDialog isOpen onClose={vi.fn()} />);
      await search("글");

      const second = screen.getByText("둘째 글").closest("button")!;
      act(() => second.focus());
      expect(selectedTitle()).toContain("둘째 글");
      fireEvent.keyDown(second, { key: "Enter" });

      expect(push).toHaveBeenCalledTimes(1);
      expect(push).toHaveBeenCalledWith(`/posts/AI/${encodeURIComponent("둘째 글.md")}`);
    });

    it("닫기 버튼에서는 글로 이동하지 않는다", async () => {
      render(<SearchDialog isOpen onClose={vi.fn()} />);
      await search("글");

      const close = screen.getAllByRole("button")[0];
      act(() => close.focus());
      fireEvent.keyDown(close, { key: "Enter" });

      expect(push).not.toHaveBeenCalled();
    });
  });

  it("한글을 조합하는 중의 화살표 입력은 두 칸을 건너뛰지 않는다", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(createResponse("첫째 글", "둘째 글", "셋째 글")));
    render(<SearchDialog isOpen onClose={vi.fn()} />);
    await search("글");

    // 조합을 끝내는 keydown 과 실제 이동 keydown 이 한 번의 키 입력에서 이어서 온다.
    const input = screen.getByRole("textbox");
    fireEvent.keyDown(input, { key: "ArrowDown", isComposing: true });
    fireEvent.keyDown(input, { key: "ArrowDown" });

    expect(selectedTitle()).toContain("둘째 글");
  });

  describe("포커스", () => {
    it("닫으면 열기 전에 포커스가 있던 요소로 돌아간다", () => {
      const view = (isOpen: boolean) => (
        <>
          <button>검색 열기</button>
          <SearchDialog isOpen={isOpen} onClose={vi.fn()} />
        </>
      );
      const { rerender } = render(view(false));
      const opener = screen.getByRole("button", { name: "검색 열기" });
      opener.focus();

      rerender(view(true));
      expect(document.activeElement).toBe(screen.getByRole("textbox"));
      rerender(view(false));

      expect(document.activeElement).toBe(opener);
    });

    it("Tab 이동이 검색 창 밖의 가려진 화면으로 나가지 않는다", async () => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(createResponse("첫째 글", "둘째 글")));
      render(<SearchDialog isOpen onClose={vi.fn()} />);
      await search("글");
      const input = screen.getByRole("textbox");
      const last = screen.getByText("둘째 글").closest("button")!;

      act(() => last.focus());
      fireEvent.keyDown(last, { key: "Tab" });
      expect(document.activeElement).toBe(input);

      fireEvent.keyDown(input, { key: "Tab", shiftKey: true });
      expect(document.activeElement).toBe(last);
    });
  });
});
