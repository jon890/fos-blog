// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const route = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

import { Header } from "./Header";

beforeEach(() => {
  route.pathname = "/";
});
afterEach(cleanup);

const searchInput = () => screen.queryByPlaceholderText("게시글 검색...");

describe("머리", () => {
  it("블로그 이름, 글, 시리즈로 가는 링크가 있다", () => {
    render(<Header />);
    expect(screen.getByRole("link", { name: "FOS Study" }).getAttribute("href")).toBe("/");
    expect(screen.getByRole("link", { name: "글" }).getAttribute("href")).toBe("/posts/latest");
    expect(screen.getByRole("link", { name: "시리즈" }).getAttribute("href")).toBe("/series");
  });

  it.each([
    ["/posts/latest", "글", "page"],
    ["/category/database", "글", "true"],
    ["/series/name", "시리즈", "true"],
  ])("%s 에서는 메뉴 %s 이 지금 자리로 표시된다", (pathname, name, current) => {
    route.pathname = pathname;
    render(<Header />);
    expect(screen.getByRole("link", { name }).getAttribute("aria-current")).toBe(current);
  });

  it.each(["/", "/posts/database/index.md", "/seriesly"])("%s 에서는 어느 메뉴도 표시하지 않는다", (pathname) => {
    route.pathname = pathname;
    render(<Header />);
    expect(document.querySelector("nav [aria-current]")).toBeNull();
  });

  it("글을 내려 읽으면 머리가 화면 위에 남고, 맨 위로 돌아오면 원래 자리로 간다", () => {
    render(<Header />);
    const head = screen.getByRole("banner");
    Object.defineProperty(head.parentElement, "offsetHeight", { value: 84 });
    const scrollTo = (y: number) => {
      Object.defineProperty(window, "scrollY", { value: y, configurable: true });
      fireEvent.scroll(window);
      return head.hasAttribute("data-stuck");
    };
    expect(scrollTo(80)).toBe(false);
    expect(scrollTo(85)).toBe(true);
    // 다시 올라가는 동안에는 남아 있어야 홈 링크를 누를 수 있다
    expect(scrollTo(40)).toBe(true);
    expect(scrollTo(0)).toBe(false);
  });

  it("찾기를 누르면 검색 창이 열린다", async () => {
    render(<Header />);
    expect(searchInput()).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "찾기" }));
    expect(searchInput()).not.toBeNull();
  });

  it.each([
    { scenario: "영문 입력", init: { key: "k", metaKey: true } },
    { scenario: "Caps Lock 이 켜진 입력", init: { key: "K", ctrlKey: true } },
    { scenario: "한글 입력", init: { key: "ㅏ", metaKey: true } },
  ])("$scenario 상태에서도 검색 단축키가 검색 창을 연다", ({ init }) => {
    render(<Header />);
    fireEvent.keyDown(document, init);
    expect(searchInput()).not.toBeNull();
  });

  it("Shift 를 함께 누른 브라우저 단축키는 가로채지 않는다", () => {
    render(<Header />);
    const notPrevented = fireEvent.keyDown(document, { key: "K", ctrlKey: true, shiftKey: true });
    expect(notPrevented).toBe(true);
    expect(searchInput()).toBeNull();
  });
});
