// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Header } from "./Header";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("./ThemeToggle", () => ({ ThemeToggle: () => null }));
vi.mock("./SearchDialog", () => ({
  SearchDialog: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <p>검색 창</p> : null),
}));

afterEach(cleanup);

describe("Header", () => {
  it.each([
    { scenario: "영문 입력", init: { key: "k", metaKey: true } },
    { scenario: "Caps Lock 이 켜진 입력", init: { key: "K", ctrlKey: true } },
    { scenario: "한글 입력", init: { key: "ㅏ", metaKey: true } },
  ])("$scenario 상태에서도 검색 단축키가 검색 창을 연다", ({ init }) => {
    render(<Header />);

    fireEvent.keyDown(document, init);

    expect(screen.getByText("검색 창")).toBeTruthy();
  });

  it("Shift 를 함께 누른 브라우저 단축키는 가로채지 않는다", () => {
    render(<Header />);

    const notPrevented = fireEvent.keyDown(document, { key: "K", ctrlKey: true, shiftKey: true });

    expect(notPrevented).toBe(true);
    expect(screen.queryByText("검색 창")).toBeNull();
  });

  it("닫힌 모바일 메뉴의 링크는 Tab 으로 옮겨 갈 수 없다", () => {
    render(<Header />);
    const mobileNav = screen.getAllByRole("navigation")[1];

    expect(mobileNav.hasAttribute("inert")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Toggle menu" }));
    expect(mobileNav.hasAttribute("inert")).toBe(false);
  });
});
