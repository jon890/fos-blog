// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FolderSidebar } from "../FolderSidebar";
import { SidebarProvider, useSidebar } from "../SidebarContext";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));

function ToggleButton() {
  const { toggle } = useSidebar();
  return <button onClick={toggle}>사이드바 열기</button>;
}

afterEach(cleanup);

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
});
