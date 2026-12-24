// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArticleHero } from "./ArticleHero";
import { SiteStats } from "./about/SiteStats";
import { MaterialCard } from "./study/MaterialCard";
import { RecommendationList } from "./study/RecommendationList";

// 한국 시간으로 2026-01-05 00:30
const EARLY_MORNING_IN_KOREA = "2026-01-04T15:30:00.000Z";

beforeEach(() => vi.stubEnv("TZ", "UTC"));

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
});

describe("서버 시간대가 UTC 일 때 화면의 날짜", () => {
  it("글 상단에 한국 날짜를 보인다", () => {
    render(
      <ArticleHero
        category="AI"
        title="새벽에 쓴 글"
        description=""
        createdAt={new Date(EARLY_MORNING_IN_KOREA)}
        readTimeMinutes={1}
        viewCount={0}
        breadcrumb={[]}
      />,
    );
    expect(screen.getByText("2026.01.05")).toBeTruthy();
  });

  it("소개 화면의 마지막 동기화에 한국 날짜를 보인다", () => {
    render(<SiteStats postCount={1} categoryCount={1} lastSyncAt={new Date(EARLY_MORNING_IN_KOREA)} />);
    expect(screen.getByText("2026-01-05")).toBeTruthy();
  });

  it("학습자료의 발행일을 날짜 필터와 같은 한국 날짜로 보인다", () => {
    render(
      <MaterialCard
        material={{
          id: 1,
          title: "자료",
          contentKey: "url:fixture",
          canonicalUrl: "https://example.com/post",
          excerpt: "",
          kind: "feed-article",
          publishedAt: EARLY_MORNING_IN_KOREA,
          sources: [],
          tags: [],
          previouslyRecommended: false,
          state: { starred: false, read: false, note: "", version: 0, updatedAt: null },
        }}
        onSaveState={vi.fn()}
      />,
    );
    expect(screen.getByText(/2026\. 1\. 5\./)).toBeTruthy();
  });

  it("추천 목록의 생성일을 한국 날짜로 보인다", () => {
    render(
      <RecommendationList
        items={[{ reportId: "report-1", generatedAt: EARLY_MORNING_IN_KOREA, topicCount: 1 }]}
        nextCursor={null}
      />,
    );
    expect(screen.getByText(/2026\. 1\. 5\./)).toBeTruthy();
  });
});
