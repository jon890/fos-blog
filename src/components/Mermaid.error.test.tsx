// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { Mermaid } from "./Mermaid";

// 오류 처리는 mermaid 라이브러리의 실제 동작에 달려 있어 mock 하지 않는다.
vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "dark", systemTheme: "dark" }),
}));

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  // 화면에 보이는 다이어그램으로 본다.
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
      observe() {
        this.callback([{ isIntersecting: true }]);
      }
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Mermaid 문법 오류", () => {
  it("페이지 끝에 mermaid 의 오류 그림을 남기지 않는다", async () => {
    render(<Mermaid chart={"flowchart LR\n  A --> B[["} />);

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(document.querySelector('body > [id^="dmermaid-"]')).toBeNull();
  });

  it("오류 문구에 든 꺾쇠를 태그로 해석하지 않고 그대로 보여준다", async () => {
    const { container } = render(
      <Mermaid chart={"flowchart LR\n  A --> B<T>[["} />,
    );

    await waitFor(() => expect(container.querySelector("pre")).not.toBeNull());
    expect(container.querySelector("pre")?.textContent).toContain("B<T>[[");
  });
});
