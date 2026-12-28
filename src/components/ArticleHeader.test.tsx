// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AUTHOR } from "@/lib/site";
import { ArticleHeader } from "./ArticleHeader";

const POST = {
  path: "AI/post.md",
  category: "AI",
  title: "새벽에 쓴 글",
  createdAt: new Date("2026-01-04T15:30:00.000Z"),
  updatedAt: new Date("2026-01-04T15:30:00.000Z"),
  readTimeMinutes: 7,
  viewCount: 1234,
};

beforeEach(() => {
  vi.stubEnv("TZ", "UTC");
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("글 머리", () => {
  it("제목 아래에 주제, 한국 날짜, 저자, 읽은 수를 보인다", () => {
    const { container } = render(<ArticleHeader {...POST} />);

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("새벽에 쓴 글");
    expect(screen.getByText("2026년 1월 5일")).toBeTruthy();
    expect(screen.getByText(AUTHOR.name)).toBeTruthy();
    expect(screen.getByText("1,234번 읽음")).toBeTruthy();
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("쓴 지 7일이 안 된 글에는 새 글 배지를 보이고, 고치기만 한 오래된 글에는 보이지 않는다", () => {
    const { rerender } = render(<ArticleHeader {...POST} createdAt={new Date()} updatedAt={new Date()} />);
    expect(screen.getByText("새 글")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("새벽에 쓴 글");

    rerender(<ArticleHeader {...POST} updatedAt={new Date()} />);
    expect(screen.queryByText("새 글")).toBeNull();
  });

  it("고친 날이 쓴 날과 다르면 수정일을 한국 날짜로 함께 보인다", () => {
    render(<ArticleHeader {...POST} updatedAt={new Date("2026-02-09T15:30:00.000Z")} />);

    expect(screen.getByText("2026년 1월 5일")).toBeTruthy();
    expect(screen.getByText("2026년 2월 10일").parentElement?.textContent).toBe("2026년 2월 10일 수정");
  });

  // UTC 로는 1월 4일과 5일이지만 한국 시간으로는 같은 5일이다.
  it.each([
    ["한국 시간으로 같은 날 고쳤으면", new Date("2026-01-05T10:00:00.000Z")],
    ["수정일을 모르면", null],
  ])("%s 수정일을 보이지 않는다", (_name, updatedAt) => {
    render(<ArticleHeader {...POST} updatedAt={updatedAt} />);

    expect(screen.getByText("2026년 1월 5일")).toBeTruthy();
    expect(screen.queryByText(/수정/)).toBeNull();
  });

  it("시리즈 글이면 시리즈 이름과 순서를 보이고 시리즈 화면으로 잇는다", () => {
    render(<ArticleHeader {...POST} series={{ name: "GPU 서빙", order: 2, total: 12 }} />);

    expect(screen.getByRole("link", { name: "GPU 서빙 시리즈 2/12" }).getAttribute("href")).toBe(
      `/series/${encodeURIComponent("GPU 서빙")}`,
    );
  });

  it("시리즈가 아닌 글에는 시리즈를 보이지 않는다", () => {
    render(<ArticleHeader {...POST} series={null} />);

    expect(screen.queryByText(/시리즈/)).toBeNull();
  });
});
