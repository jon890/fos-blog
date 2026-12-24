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
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Mermaid 문법 오류", () => {
  it("페이지 끝에 mermaid 의 오류 그림을 남기지 않는다", async () => {
    render(<Mermaid chart={"flowchart LR\n  A --> B[["} />);

    await waitFor(() => expect(console.error).toHaveBeenCalled());
    expect(document.querySelector('body > [id^="dmermaid-"]')).toBeNull();
  });
});
