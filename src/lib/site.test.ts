import { describe, expect, it } from "vitest";
import { getSeriesDescription, PAGES, shareTitle, SITE } from "./site";

describe("사이트 문구", () => {
  it("공유 제목은 화면 이름 뒤에 블로그 이름을 붙인다", () => {
    expect(shareTitle(PAGES.about.title)).toBe("소개 | FOS Study");
  });

  it("표에 있는 시리즈는 설명이 있고, 새 시리즈는 설명이 없다", () => {
    expect(getSeriesDescription("PostgreSQL 실행 계획 읽기")).toContain("실행 계획");
    expect(getSeriesDescription("새로 시작한 시리즈")).toBeUndefined();
    expect(getSeriesDescription("constructor")).toBeUndefined();
  });

  it("설명은 공손체 문장으로 끝나고, 화면마다 다르다", () => {
    const descriptions = [SITE.description, ...Object.values(PAGES).map((page) => page.description)];
    for (const description of descriptions) expect(description).toMatch(/니다\.$/);
    expect(new Set(descriptions).size).toBe(descriptions.length);
  });
});
