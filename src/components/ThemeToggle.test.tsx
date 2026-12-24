// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "./ThemeProvider";
import { ThemeToggle } from "./ThemeToggle";

function useDevice(scheme: "light" | "dark") {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query === `(prefers-color-scheme: ${scheme})`,
    media: query,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
}

const renderToggle = () =>
  render(
    <ThemeProvider>
      <ThemeToggle />
    </ThemeProvider>,
  );
const root = document.documentElement;

beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  root.className = "";
  vi.unstubAllGlobals();
});

describe("테마", () => {
  it.each(["light", "dark"] as const)("고른 적이 없으면 기기 설정(%s)을 따르고 기억하지 않는다", (scheme) => {
    useDevice(scheme);
    renderToggle();
    expect(root.classList.contains(scheme)).toBe(true);
    expect(localStorage.getItem("theme")).toBeNull();
  });

  it("전에 고른 값이 기기 설정보다 앞선다", () => {
    localStorage.setItem("theme", "light");
    useDevice("dark");
    renderToggle();
    expect(root.classList.contains("light")).toBe(true);
    expect(root.classList.contains("dark")).toBe(false);
  });

  it("단추를 누르면 지금 보이는 테마의 반대로 바뀌고 기억한다", async () => {
    useDevice("dark");
    renderToggle();
    const button = screen.getByRole("button", { name: "밝은 테마와 어두운 테마 바꾸기" });

    await userEvent.click(button);
    expect(root.classList.contains("light")).toBe(true);
    expect(localStorage.getItem("theme")).toBe("light");

    await userEvent.click(button);
    expect(root.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("theme")).toBe("dark");
  });
});
