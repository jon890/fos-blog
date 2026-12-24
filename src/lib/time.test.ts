import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { formatRelativeKo, formatYYYYMMDD } from "./time";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-07T12:00:00Z"));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("formatYYYYMMDD", () => {
  it("서버 시간대가 UTC 여도 한국 날짜로 보인다", () => {
    vi.stubEnv("TZ", "UTC");
    expect(formatYYYYMMDD(new Date("2026-01-04T15:00:00Z"))).toBe("2026.01.05");
  });

  it("값이 없거나 해석할 수 없으면 줄표를 보인다", () => {
    expect(formatYYYYMMDD(null)).toBe("—");
    expect(formatYYYYMMDD("not-a-date")).toBe("—");
  });
});

describe("formatRelativeKo", () => {
  it.each(["UTC", "Asia/Seoul"])("시간대가 %s 여도 DB 문자열의 지난 날수가 같다", (timeZone) => {
    vi.stubEnv("TZ", timeZone);
    expect(formatRelativeKo("2026-05-04 12:00:00")).toBe("3일 전");
  });

  it("값이 없거나 해석할 수 없으면 줄표를 보인다", () => {
    expect(formatRelativeKo(null)).toBe("—");
    expect(formatRelativeKo(new Date("not-a-date"))).toBe("—");
  });
});
