// @vitest-environment jsdom

import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisitReporter } from "./VisitReporter";

const fetchMock = vi.fn();
const reportedPathnames = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body).pathname);

function setPrerendering(value: boolean) {
  Object.defineProperty(document, "prerendering", { value, configurable: true });
}

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, "prerendering");
});

describe("VisitReporter", () => {
  it("화면이 열리면 방문을 한 번 알리고 다시 그려도 또 알리지 않는다", () => {
    const { container, rerender } = render(<VisitReporter pathname="/posts/a.md" />);
    rerender(<VisitReporter pathname="/posts/a.md" />);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/visit", expect.objectContaining({ method: "POST" }));
    expect(reportedPathnames()).toEqual(["/posts/a.md"]);
    expect(container.innerHTML).toBe("");
  });

  it("다른 글로 옮기면 그 글의 방문을 알린다", () => {
    const { rerender } = render(<VisitReporter pathname="/posts/a.md" />);
    rerender(<VisitReporter pathname="/posts/b.md" />);
    expect(reportedPathnames()).toEqual(["/posts/a.md", "/posts/b.md"]);
  });

  it("브라우저가 미리 그려 둔 화면은 실제로 열릴 때 알린다", () => {
    setPrerendering(true);
    render(<VisitReporter pathname="/posts/a.md" />);
    expect(fetchMock).not.toHaveBeenCalled();

    document.dispatchEvent(new Event("prerenderingchange"));
    expect(reportedPathnames()).toEqual(["/posts/a.md"]);
  });

  it("방문을 알리지 못해도 처리하지 않은 오류를 남기지 않는다", async () => {
    const onUnhandled = vi.fn();
    process.on("unhandledRejection", onUnhandled);
    try {
      fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
      render(<VisitReporter pathname="/" />);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(fetchMock).toHaveBeenCalledOnce();
      expect(onUnhandled).not.toHaveBeenCalled();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
