// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { TableOfContents } from "./TableOfContents";

const VIEWPORT_HEIGHT = 1000;
const HEADING_HEIGHT = 40;
const TOC = [
  { level: 2, text: "하나", slug: "one" },
  { level: 2, text: "둘", slug: "two" },
  { level: 2, text: "셋", slug: "three" },
];
/** 문서 맨 위에서 잰 제목의 위치 */
const HEADING_TOP: Record<string, number> = { one: 500, two: 3000, three: 6000 };

let scrollTo: (y: number) => void;

/** jsdom 에는 배치가 없어, 제목 위치와 rootMargin 으로 교차 여부를 계산하고 바뀐 것만 알린다. */
class FakeIntersectionObserver {
  private states = new Map<Element, boolean>();
  private scrollY = 0;

  constructor(
    private callback: (entries: Partial<IntersectionObserverEntry>[]) => void,
    private options: { rootMargin: string },
  ) {
    scrollTo = (y) => {
      this.scrollY = y;
      this.notify();
    };
  }

  observe(element: Element) {
    this.states.set(element, false);
  }

  disconnect() {
    this.states.clear();
  }

  private notify() {
    const [top, , bottom] = this.options.rootMargin
      .split(" ")
      .map((margin) =>
        margin.endsWith("%")
          ? (Number.parseFloat(margin) / 100) * VIEWPORT_HEIGHT
          : Number.parseFloat(margin),
      );
    const entries: Partial<IntersectionObserverEntry>[] = [];
    for (const [target, previous] of this.states) {
      const headingTop = HEADING_TOP[target.id] - this.scrollY;
      const isIntersecting =
        headingTop + HEADING_HEIGHT >= -top && headingTop <= VIEWPORT_HEIGHT + bottom;
      if (isIntersecting === previous) continue;
      this.states.set(target, isIntersecting);
      entries.push({ target, isIntersecting });
    }
    if (entries.length > 0) this.callback(entries);
  }
}

function activeItem() {
  return screen
    .getAllByRole("link")
    .find((link) => link.className.includes("font-medium"))
    ?.getAttribute("href");
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
  render(
    <>
      {TOC.map(({ slug, text }) => (
        <h2 key={slug} id={slug}>
          {text}
        </h2>
      ))}
      <TableOfContents toc={TOC} />
    </>,
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("TableOfContents", () => {
  it("아래로 읽으면 지금 읽는 절을 강조한다", () => {
    act(() => scrollTo(400));
    expect(activeItem()).toBe("#one");
    act(() => scrollTo(2900));
    expect(activeItem()).toBe("#two");
  });

  it("위로 되돌아가 앞 절의 본문을 읽으면 앞 절을 강조한다", () => {
    act(() => scrollTo(2900));
    act(() => scrollTo(2000));
    expect(activeItem()).toBe("#one");
  });

  it("제목을 건너뛰어 멀리 이동해도 도착한 절을 강조한다", () => {
    act(() => scrollTo(400));
    act(() => scrollTo(8000));
    expect(activeItem()).toBe("#three");
  });
});
