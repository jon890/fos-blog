// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SiteFooter } from "./SiteFooter";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const respond = (ok: boolean) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, json: async () => ({ totalCount: 12345, todayCount: 7 }) })),
  );

describe("꼬리", () => {
  it.each([
    ["모든 글", "/posts/latest"],
    ["주제", "/categories"],
    ["용어 사전", "/glossary"],
    ["소개", "/about"],
    ["연락처", "/contact"],
    ["개인정보처리방침", "/privacy"],
    ["RSS", "/rss.xml"],
    ["GitHub", "https://github.com/jon890/fos-study"],
  ])("%s 로 가는 링크가 있다", (name, href) => {
    respond(true);
    render(<SiteFooter />);
    expect(screen.getByRole("link", { name }).getAttribute("href")).toBe(href);
  });

  it("오늘과 지금까지의 방문자 수를 보인다", async () => {
    respond(true);
    render(<SiteFooter />);
    const total = await screen.findByText("12,345");
    expect(total.parentElement?.textContent).toBe("오늘 7명, 지금까지 12,345명이 다녀갔습니다.");
  });

  it("방문자 수를 받지 못하면 그 줄만 비운다", async () => {
    respond(false);
    render(<SiteFooter />);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(screen.queryByText(/다녀갔습니다/)).toBeNull();
    expect(screen.getByRole("link", { name: "소개" })).toBeTruthy();
  });
});
