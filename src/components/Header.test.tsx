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

  it("찾기를 누르면 검색 창이 열린다", async () => {
    render(<Header />);
    expect(searchInput()).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "찾기" }));
    expect(searchInput()).not.toBeNull();
  });

  it.each([{ metaKey: true }, { ctrlKey: true }])("단축키 %o 와 K 로 검색 창이 열린다", (modifier) => {
    render(<Header />);
    fireEvent.keyDown(document, { key: "k", ...modifier });
    expect(searchInput()).not.toBeNull();
  });
});
