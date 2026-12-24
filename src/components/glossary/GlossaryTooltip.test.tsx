// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GlossaryTooltip } from "./GlossaryTooltip";

const DEFAULT_INNER_WIDTH = window.innerWidth;

afterEach(() => {
  cleanup();
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: DEFAULT_INNER_WIDTH,
  });
});

function renderTooltip(id = "llm", term = "LLM") {
  return render(
    <GlossaryTooltip
      id={id}
      term={term}
      fullName="Large Language Model"
      summary="대규모 언어 모델"
    >
      {term}
    </GlossaryTooltip>,
  );
}

describe("GlossaryTooltip", () => {
  it("hover와 focus로 열고 aria-describedby를 tooltip id와 연결한다", async () => {
    const user = userEvent.setup();
    renderTooltip();
    const trigger = screen.getByTitle(/Large Language Model/);

    await user.hover(trigger);
    const tooltip = screen.getByRole("tooltip");
    expect(trigger.getAttribute("aria-describedby")).toBe(tooltip.id);
    expect(screen.getByText("(Large Language Model)")).toBeTruthy();
    expect(screen.getByRole("link", { name: "용어집에서 보기" })).toHaveProperty(
      "href",
      "http://localhost:3000/glossary#llm",
    );

    await user.unhover(trigger);
    expect(screen.queryByRole("tooltip")).toBeNull();
    await user.tab();
    expect(screen.getByRole("tooltip")).toBeTruthy();
  });

  it("click으로 열고 바깥 pointer로 닫는다", async () => {
    const user = userEvent.setup();
    renderTooltip();
    await user.click(screen.getByTitle(/Large Language Model/));
    expect(screen.getByRole("tooltip")).toBeTruthy();

    fireEvent.pointerDown(document.body);
    expect(screen.queryByRole("tooltip")).toBeNull();
  });

  it("좁은 화면에서는 tooltip 좌표를 viewport 여백 안으로 제한한다", async () => {
    const user = userEvent.setup();
    Object.defineProperty(window, "innerWidth", {
      configurable: true,
      value: 320,
    });
    renderTooltip();
    const trigger = screen.getByTitle(/Large Language Model/);
    trigger.getBoundingClientRect = () =>
      ({ left: 100, right: 130, width: 30 } as DOMRect);

    await user.click(trigger);

    const tooltip = screen.getByRole("tooltip");
    expect(100 + Number.parseFloat(tooltip.style.left)).toBe(16);
    expect(tooltip.className).toContain("max-w-[calc(100vw-2rem)]");
  });

  it("ESC로 닫고 trigger에 focus를 유지한다", async () => {
    const user = userEvent.setup();
    renderTooltip();
    const trigger = screen.getByTitle(/Large Language Model/);
    trigger.focus();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("다른 glossary tooltip이 열리면 기존 tooltip을 닫는다", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <GlossaryTooltip id="llm" term="LLM" summary="언어 모델">
          LLM
        </GlossaryTooltip>
        <GlossaryTooltip id="rag" term="RAG" summary="검색 증강 생성">
          RAG
        </GlossaryTooltip>
      </div>,
    );

    const [llm, rag] = screen.getAllByTitle(/:/);
    await user.hover(llm);
    expect(screen.getByRole("tooltip").textContent).toContain("언어 모델");
    await user.hover(rag);
    expect(screen.getAllByRole("tooltip")).toHaveLength(1);
    expect(screen.getByRole("tooltip").textContent).toContain("검색 증강 생성");
  });

  it("tooltip 안 링크에 포커스가 있을 때도 ESC로 닫는다", async () => {
    const user = userEvent.setup();
    renderTooltip();
    const trigger = screen.getByTitle(/Large Language Model/);
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(
      screen.getByRole("link", { name: "용어집에서 보기" }),
    );

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("tooltip")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("trigger와 tooltip 상자 사이의 간격도 tooltip에 속해 마우스를 옮겨도 닫히지 않는다", async () => {
    const user = userEvent.setup();
    renderTooltip();
    await user.hover(screen.getByTitle(/Large Language Model/));

    // margin 은 요소의 영역이 아니라서 지나는 순간 mouseleave 가 난다. padding 으로 띄워야 한다.
    const classNames = screen.getByRole("tooltip").className.split(" ");
    expect(classNames).toContain("bottom-full");
    expect(classNames).toContain("pb-2");
    expect(classNames.some((name) => name.startsWith("mb-"))).toBe(false);
  });
});
