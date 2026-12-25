// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArticleHeaderArt } from "./ArticleHeaderArt";
import { CoverArt } from "./CoverArt";

const drawCover = vi.fn();
vi.mock("./cover/draw-cover", () => ({ drawCover: (...args: unknown[]) => drawCover(...args) }));

const near = new Set<(entries: unknown[]) => void>();
const resized = new Set<() => void>();
let frames: Map<number, FrameRequestCallback>;
let handle = 0;
let width = 184;

const comeNear = () => [...near].forEach((callback) => callback([{ isIntersecting: true }]));
const runFrame = () => {
  const due = [...frames.values()];
  frames.clear();
  due.forEach((callback) => callback(0));
};

const SUBJECT = { title: "제목", path: "java/a.md", background: "#bf4b28", topicScene: "heap" } as const;

beforeEach(() => {
  frames = new Map();
  width = 184;
  drawCover.mockReset();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      constructor(private callback: (entries: unknown[]) => void) {}
      observe = () => void near.add(this.callback);
      disconnect = () => void near.delete(this.callback);
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private callback: () => void) {}
      observe = () => {
        resized.add(this.callback);
        this.callback();
      };
      disconnect = () => void resized.delete(this.callback);
    },
  );
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++handle, callback);
    return handle;
  });
  vi.stubGlobal("cancelAnimationFrame", (cancelled: number) => frames.delete(cancelled));
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(() => width);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(124);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => ({ setTransform: () => {} }) as unknown as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  cleanup();
  near.clear();
  resized.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("글 그림 컴포넌트", () => {
  it("화면에 가까워지기 전에는 그리지 않고, 가까워지면 한 번 그린다", async () => {
    render(<CoverArt {...SUBJECT} />);
    runFrame();
    expect(drawCover).not.toHaveBeenCalled();
    comeNear();
    await vi.waitFor(() => expect(frames.size).toBe(1));
    runFrame();
    runFrame();
    expect(drawCover).toHaveBeenCalledTimes(1);
    expect(drawCover.mock.calls[0][2]).toMatchObject({ width: 184, height: 124 });
    expect(near.size).toBe(0);
  });

  it("크기가 바뀌면 새 크기로 다시 그린다", async () => {
    render(<CoverArt {...SUBJECT} />);
    comeNear();
    await vi.waitFor(() => expect(frames.size).toBe(1));
    runFrame();
    width = 104;
    resized.forEach((callback) => callback());
    runFrame();
    expect(drawCover).toHaveBeenCalledTimes(2);
    expect(drawCover.mock.calls[1][2]).toMatchObject({ width: 104 });
  });

  it("그리기 전에 사라지면 예약과 관찰자가 남지 않는다", async () => {
    const { unmount } = render(
      <StrictMode>
        <CoverArt {...SUBJECT} />
      </StrictMode>,
    );
    comeNear();
    await vi.waitFor(() => expect(frames.size).toBe(1));
    unmount();
    expect(frames.size).toBe(0);
    expect(near.size).toBe(0);
    expect(resized.size).toBe(0);
    expect(drawCover).not.toHaveBeenCalled();
  });

  it("그림은 보조 기기에 숨기고, 글 머리의 제목은 그대로 읽힌다", () => {
    const { container } = render(
      <ArticleHeaderArt {...SUBJECT}>
        <h1>제목</h1>
      </ArticleHeaderArt>,
    );
    expect(screen.getByRole("heading", { name: "제목" })).toBeTruthy();
    expect(container.querySelector("canvas")?.getAttribute("aria-hidden")).toBe("true");
  });
});
