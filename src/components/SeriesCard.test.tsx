// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./hall/CoverArt", () => ({ CoverArt: () => null }));

import { SeriesCard } from "./SeriesCard";

afterEach(cleanup);

function renderCard(name: string) {
  const path = "database/postgresql/plan.md";
  const firstPost = { path, slug: path, title: "첫 글", category: "database", description: null };
  return render(<SeriesCard series={{ name, postCount: 3, latestUpdatedAt: null, firstPost }} />);
}

describe("SeriesCard", () => {
  it("설명이 표에 있는 시리즈는 이름과 설명, 글 수를 보인다", () => {
    renderCard("PostgreSQL 실행 계획 읽기");
    const card = screen.getByRole("link");
    expect(card.getAttribute("href")).toBe(`/series/${encodeURIComponent("PostgreSQL 실행 계획 읽기")}`);
    expect([...card.children].map((child) => child.textContent)).toEqual([
      "PostgreSQL 실행 계획 읽기",
      "실행 계획의 한 줄 한 줄이 무엇을 말하는지 읽는 법을 익힙니다.",
      "모두 3편",
    ]);
  });

  it("표에 없는 시리즈는 설명을 지어내지 않는다", () => {
    renderCard("새로 시작한 시리즈");
    expect([...screen.getByRole("link").children].map((child) => child.textContent)).toEqual([
      "새로 시작한 시리즈",
      "모두 3편",
    ]);
  });
});
