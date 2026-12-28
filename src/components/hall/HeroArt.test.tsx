// @vitest-environment jsdom

import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { createRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HeroArt, type HeroArtHandle } from "./HeroArt";
import type { HeroProgress } from "./hero/types";
import { TOPICS, createPosts } from "./test-support";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

class FakeObserver {
  static active = new Set<FakeObserver>();
  constructor(readonly callback: (entries: unknown[]) => void) {}
  observe() {
    FakeObserver.active.add(this);
  }
  disconnect() {
    FakeObserver.active.delete(this);
  }
}
class FakeResizeObserver extends FakeObserver {
  observe() {
    super.observe();
    this.callback([]);
  }
}

const motionListeners = new Set<() => void>();
const motion = { matches: false };
let frames: Map<number, FrameRequestCallback>;
let handle = 0;
let now = 0;
let visibility: DocumentVisibilityState;

function run(seconds: number) {
  act(() => {
    for (let frame = 0; frame < seconds * 60; frame++) {
      now += 1000 / 60;
      const due = [...frames.values()];
      frames.clear();
      due.forEach((callback) => callback(now));
    }
  });
}

const setOnScreen = (isIntersecting: boolean) =>
  act(() => {
    for (const observer of FakeObserver.active) {
      if (!(observer instanceof FakeResizeObserver)) observer.callback([{ isIntersecting }]);
    }
  });

beforeEach(() => {
  frames = new Map();
  motion.matches = false;
  visibility = "visible";
  push.mockReset();
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.stubGlobal("ResizeObserver", FakeResizeObserver);
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.set(++handle, callback);
    return handle;
  });
  vi.stubGlobal("cancelAnimationFrame", (cancelled: number) => frames.delete(cancelled));
  vi.stubGlobal("matchMedia", () => ({
    get matches() {
      return motion.matches;
    },
    addEventListener: (_: string, listener: () => void) => motionListeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => motionListeners.delete(listener),
  }));
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(1440);
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(780);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
    () => new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D,
  );
});

afterEach(() => {
  cleanup();
  FakeObserver.active.clear();
  motionListeners.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function renderHero(props: Partial<Parameters<typeof HeroArt>[0]> = {}) {
  const posts = createPosts(296);
  const view = render(<HeroArt posts={posts} topics={TOPICS} scene="find" {...props} />);
  // 그림 코드를 처음 불러올 때는 컴퓨터가 바쁘면 1초를 넘긴다.
  await vi.waitFor(() => expect(FakeObserver.active.size).toBe(2), { timeout: 15_000 });
  setOnScreen(true);
  const rerender = (next: Partial<Parameters<typeof HeroArt>[0]>) =>
    view.rerender(<HeroArt posts={posts} topics={TOPICS} scene="find" {...props} {...next} />);
  return { ...view, rerender, label: view.container.querySelector("a") as HTMLAnchorElement };
}

describe("첫 화면 그림 컴포넌트", () => {
  it("찾은 글의 이름표를 그 글로 가는 링크로 보여 준다", async () => {
    const { label } = await renderHero();
    expect(label.style.visibility).toBe("hidden");
    run(5);
    expect(label.style.visibility).toBe("visible");
    expect(label.getAttribute("href")).toBe("/posts/0");
    expect(label.textContent).toBe("글 0데이터베이스, 2024년 1월 1일");
  });

  it("다른 글 찾기와 DB 를 느리게 만들기의 결과를 콜백으로 알린다", async () => {
    const progress: HeroProgress[] = [];
    const onProgress = (next: HeroProgress) => void progress.push(next);
    const ref = createRef<HeroArtHandle>();
    const { rerender } = await renderHero({ onProgress, ref });
    run(4);
    act(() => ref.current?.findNext());
    expect(progress[progress.length - 1]).toMatchObject({ post: { href: "/posts/7" }, pagesRead: 1 });

    rerender({ scene: "queue", databaseSlow: true });
    run(12);
    const last = progress[progress.length - 1];
    expect(last.kind === "queue" && last.rejected).toBeGreaterThan(0);
  });

  it("그림 속 글을 누르면 그 글로 간다", async () => {
    const { container } = await renderHero();
    run(4);
    fireEvent.click(container.querySelectorAll("canvas")[1], { clientX: 1000, clientY: 520 });
    expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/posts\/\d+$/));
  });

  it("화면 밖으로 나가거나 탭이 가려지면 멈추고, 돌아오면 다시 움직인다", async () => {
    await renderHero();
    run(1);
    expect(frames.size).toBe(1);
    setOnScreen(false);
    expect(frames.size).toBe(0);
    setOnScreen(true);
    expect(frames.size).toBe(1);
    visibility = "hidden";
    fireEvent(document, new Event("visibilitychange"));
    expect(frames.size).toBe(0);
    visibility = "visible";
    fireEvent(document, new Event("visibilitychange"));
    expect(frames.size).toBe(1);
  });

  it("움직임 줄이기를 도중에 켜면 한 장만 그리고 멈춘다", async () => {
    await renderHero();
    run(1);
    motion.matches = true;
    act(() => motionListeners.forEach((listener) => listener()));
    run(0.1);
    expect(frames.size).toBe(0);
  });

  it("사라지면 예약한 프레임과 관찰자, 이벤트가 남지 않는다", async () => {
    const removeListener = vi.spyOn(document, "removeEventListener");
    const { unmount } = await renderHero();
    run(1);
    unmount();
    expect(frames.size).toBe(0);
    expect(FakeObserver.active.size).toBe(0);
    expect(motionListeners.size).toBe(0);
    expect(removeListener).toHaveBeenCalledWith("visibilitychange", expect.any(Function));
  });
});
