import { describe, expect, it } from "vitest";
import robots from "./robots";

const [rule] = [robots().rules].flat();

describe("robots.txt", () => {
  it("화면을 그리는 데 필요한 /_next/ 파일을 검색엔진이 읽을 수 있다", () => {
    expect([rule.disallow].flat().some((path) => path?.startsWith("/_next"))).toBe(false);
  });

  it("API 는 막고 공유 이미지는 연다", () => {
    expect(rule.disallow).toContain("/api/");
    expect(rule.allow).toContain("/api/og/");
  });
});
