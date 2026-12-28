import { describe, expect, it } from "vitest";
import { isNewPost } from "./new-post";

const NOW = new Date("2026-12-28T03:00:00.000Z");

describe("새 글의 기준", () => {
  it.each([
    ["방금 쓴 글은", "2026-12-28T03:00:00.000Z", true],
    ["쓴 지 7일이 되기 1초 전인 글은", "2026-12-21T03:00:01.000Z", true],
    ["쓴 지 꼭 7일이 된 글은", "2026-12-21T03:00:00.000Z", false],
    ["몇 달 전에 쓴 글은", "2026-04-01T03:00:00.000Z", false],
  ])("%s 새 글인지: %s → %s", (_name, createdAt, expected) => {
    expect(isNewPost(new Date(createdAt), NOW)).toBe(expected);
    expect(isNewPost(createdAt, NOW)).toBe(expected);
  });

  it("작성일을 모르거나 읽을 수 없으면 새 글로 보지 않는다", () => {
    expect(isNewPost(null, NOW)).toBe(false);
    expect(isNewPost(undefined, NOW)).toBe(false);
    expect(isNewPost("날짜 아님", NOW)).toBe(false);
  });
});
