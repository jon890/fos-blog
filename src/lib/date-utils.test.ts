import { afterEach, describe, expect, it, vi } from "vitest";
import { formatDate, getDisplayYear } from "./date-utils";

afterEach(() => vi.unstubAllEnvs());

describe.each([
  { timeZone: "UTC", offset: 0 },
  { timeZone: "Asia/Seoul", offset: -540 },
  { timeZone: "America/Los_Angeles", offset: 480 },
])("실행 환경의 시간대가 $timeZone 일 때", ({ timeZone, offset }) => {
  function useTimeZone() {
    vi.stubEnv("TZ", timeZone);
    // 시간대가 실제로 바뀌지 않으면 아래 검증이 의미가 없다.
    expect(new Date("2026-01-05T00:00:00Z").getTimezoneOffset()).toBe(offset);
  }

  it("한국 시간 0시부터 9시 사이의 글을 한국 날짜로 보인다", () => {
    useTimeZone();
    expect(formatDate(new Date("2026-01-04T14:59:59Z"))).toBe("2026.01.04");
    expect(formatDate(new Date("2026-01-04T15:00:00Z"))).toBe("2026.01.05");
    expect(formatDate("2026-01-04T23:59:59.000Z")).toBe("2026.01.05");
  });

  it("시간대 없는 DB 문자열을 UTC 로 읽어 한국 날짜로 보인다", () => {
    useTimeZone();
    expect(formatDate("2026-01-04 14:59:59")).toBe("2026.01.04");
    expect(formatDate("2026-01-04 15:00:00")).toBe("2026.01.05");
    expect(formatDate("2026-01-04 15:00:00.123")).toBe("2026.01.05");
  });

  it("한국 시간으로 해가 바뀌면 새 연도를 보인다", () => {
    useTimeZone();
    expect(getDisplayYear(new Date("2025-12-31T14:59:59Z"))).toBe("2025");
    expect(getDisplayYear(new Date("2025-12-31T15:00:00Z"))).toBe("2026");
  });
});

describe("formatDate", () => {
  it("값이 없으면 빈 문자열을 돌려준다", () => {
    expect(formatDate(null)).toBe("");
    expect(formatDate(undefined)).toBe("");
  });

  it("해석할 수 없는 날짜면 빈 문자열을 돌려준다", () => {
    expect(formatDate(new Date("not-a-date"))).toBe("");
    expect(formatDate("not-a-date")).toBe("");
  });
});
