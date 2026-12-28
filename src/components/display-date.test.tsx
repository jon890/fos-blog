// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SiteStats } from "./about/SiteStats";

// 한국 시간으로 2026-01-05 00:30
const EARLY_MORNING_IN_KOREA = "2026-01-04T15:30:00.000Z";

beforeEach(() => vi.stubEnv("TZ", "UTC"));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("서버 시간대가 UTC 일 때 화면의 날짜", () => {
  it("소개 화면의 마지막 동기화에 한국 날짜를 보인다", () => {
    render(<SiteStats postCount={1} categoryCount={1} lastSyncAt={new Date(EARLY_MORNING_IN_KOREA)} />);
    expect(screen.getByText("2026년 1월 5일")).toBeTruthy();
  });
});
