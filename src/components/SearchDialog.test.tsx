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
});
