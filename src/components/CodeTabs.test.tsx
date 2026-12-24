// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";

/** 고른 언어는 모듈이 기억하므로, 다른 글을 새로 연 상황은 모듈을 다시 불러와 만든다. */
async function openPage(...groups: string[][]) {
  cleanup();
  vi.resetModules();
  const { CodeTabs } = await import("./CodeTabs");
  const page = (
    <>
      {groups.map((names, index) => (
        <CodeTabs key={index} tabs={names.map((name) => ({ name, panel: <pre>{`${index}-${name}`}</pre> }))} />
      ))}
    </>
  );
  render(page);
  return page;
}

/** 보이는 코드. 숨긴 칸은 접근성 트리에 없다. */
const shownCode = () =>
  screen.getAllByRole("tabpanel").map((panel) => panel.querySelector("pre")?.textContent);
const tab = (name: string, group = 0) => screen.getAllByRole("tab", { name })[group];

beforeEach(() => {
  window.scrollBy = vi.fn();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("CodeTabs", () => {
  it("고른 적이 없으면 첫 언어를 보인다", async () => {
    await openPage(["Python", "Java"]);

    expect(shownCode()).toEqual(["0-Python"]);
    expect(tab("Python").getAttribute("aria-selected")).toBe("true");
  });

  it("언어를 고르면 같은 화면의 다른 묶음도 그 언어로 바꾼다", async () => {
    await openPage(["Python", "Java"], ["Java", "Go"], ["Go", "Java"]);
    await userEvent.click(tab("Java"));

    expect(shownCode()).toEqual(["0-Java", "1-Java", "2-Java"]);
  });

  it("고른 언어를 기억해 다른 글에서도 먼저 보인다", async () => {
    await openPage(["Python", "Java"]);
    await userEvent.click(tab("Java"));
    await openPage(["Go", "Python", "Java"]);

    expect(shownCode()).toEqual(["0-Java"]);
  });

  it("기억한 언어가 없는 묶음은 첫 언어를 보인다", async () => {
    localStorage.setItem("code-tab", "Rust");
    await openPage(["Python", "Java"]);

    expect(shownCode()).toEqual(["0-Python"]);
  });

  it("저장소를 쓸 수 없는 브라우저에서도 코드를 보이고 언어를 바꾼다", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new DOMException("막힘", "SecurityError");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("막힘", "SecurityError");
    });
    await openPage(["Python", "Java"]);
    expect(shownCode()).toEqual(["0-Python"]);

    await userEvent.click(tab("Java"));
    expect(shownCode()).toEqual(["0-Java"]);
  });

  it("화살표, Home, End 로 언어를 옮기고 Tab 은 고른 언어에만 멈춘다", async () => {
    const user = userEvent.setup();
    await openPage(["Python", "Java", "Go"]);

    await user.tab();
    expect(document.activeElement).toBe(tab("Python"));
    await user.keyboard("{ArrowRight}");
    expect(document.activeElement).toBe(tab("Java"));
    expect(shownCode()).toEqual(["0-Java"]);
    await user.keyboard("{End}");
    expect(shownCode()).toEqual(["0-Go"]);
    await user.keyboard("{ArrowRight}");
    expect(shownCode()).toEqual(["0-Python"]);
    await user.keyboard("{ArrowLeft}");
    expect(shownCode()).toEqual(["0-Go"]);
    await user.keyboard("{Home}");
    expect(shownCode()).toEqual(["0-Python"]);

    await user.tab();
    expect(document.activeElement?.getAttribute("role")).not.toBe("tab");
  });

  it("서버가 보낸 화면에 모든 언어의 코드와, 자바스크립트를 껐을 때 모두 보이는 규칙이 있다", async () => {
    localStorage.setItem("code-tab", "Java");
    const html = renderToString(await openPage(["Python", "Java"]));

    expect(html).toContain("0-Python");
    expect(html).toContain("0-Java");
    // 본문 CSS 의 선택자가 더 구체적이라 !important 가 없으면 눌러도 반응이 없는 탭이 남는다.
    expect(html).toMatch(/<noscript><style>[^<]*\.code-tabs-list\{display:none!important\}/);
    expect(html).toMatch(/<noscript><style>[^<]*\.code-tabs-panel\{display:block!important\}/);
    // 서버는 고른 언어를 모른다. 첫 언어로 그려야 브라우저가 이어받을 때 어긋나지 않는다.
    expect(html).toMatch(/aria-selected="true"[^>]*>Python/);
  });
});
