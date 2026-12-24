// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FolderSidebar } from "../FolderSidebar";
import { SidebarProvider, useSidebar } from "../SidebarContext";

const navigation = vi.hoisted(() => ({ pathname: "/" }));
vi.mock("next/navigation", () => ({ usePathname: () => navigation.pathname }));

function ToggleButton() {
  const { toggle } = useSidebar();
  return <button onClick={toggle}>사이드바 열기</button>;
}

afterEach(() => {
  cleanup();
  navigation.pathname = "/";
});

describe("FolderSidebar", () => {
  it("열린 동안에만 그림자를 넣는다", () => {
    render(
      <SidebarProvider>
        <ToggleButton />
        <FolderSidebar folderPaths={[["AI"]]} posts={[]} />
      </SidebarProvider>,
    );
    const drawer = screen.getByRole("complementary");

    expect(drawer.classList).toContain("-translate-x-full");
    expect(drawer.classList).not.toContain("shadow-2xl");

    fireEvent.click(screen.getByRole("button", { name: "사이드바 열기" }));
    expect(drawer.classList).toContain("translate-x-0");
    expect(drawer.classList).toContain("shadow-2xl");

    fireEvent.click(screen.getByRole("button", { name: "사이드바 닫기" }));
    expect(drawer.classList).toContain("-translate-x-full");
    expect(drawer.classList).not.toContain("shadow-2xl");
  });

  describe("이름에 특수 문자가 든 경로", () => {
    const post = { path: "C#/100% 정리?.md", title: "C# 정리" };

    it("글과 폴더 링크가 끊기지 않는다", () => {
      render(<FolderSidebar folderPaths={[["C#"]]} posts={[post]} />);

      expect(screen.getByRole("link", { name: "C# 정리" }).getAttribute("href")).toBe(
        "/posts/C%23/100%25%20%EC%A0%95%EB%A6%AC%3F.md",
      );
      expect(
        screen.getByRole("link", { name: "C# 페이지로 이동" }).getAttribute("href"),
      ).toBe("/category/C%23");
    });

    it("지금 보는 글과 폴더를 강조한다", () => {
      navigation.pathname = "/posts/C%23/100%25%20%EC%A0%95%EB%A6%AC%3F.md";
      const { rerender } = render(<FolderSidebar folderPaths={[["C#"]]} posts={[post]} />);
      expect(screen.getByRole("link", { name: "C# 정리" }).className).toContain("bg-blue-50");

      navigation.pathname = "/category/C%23";
      rerender(<FolderSidebar folderPaths={[["C#"]]} posts={[post]} />);
      expect(
        screen.getByRole("link", { name: "C# 페이지로 이동" }).className,
      ).toContain("bg-blue-50");
    });
  });

  it("닫힌 동안에는 가려진 링크로 Tab 이동을 할 수 없다", () => {
    render(
      <SidebarProvider>
        <ToggleButton />
        <FolderSidebar folderPaths={[["AI"]]} posts={[]} />
      </SidebarProvider>,
    );
    const drawer = screen.getByRole("complementary");
    expect(drawer.hasAttribute("inert")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "사이드바 열기" }));
    expect(drawer.hasAttribute("inert")).toBe(false);
  });
});
