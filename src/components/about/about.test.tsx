// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ProfileCard } from "./ProfileCard";
import { SiteStats } from "./SiteStats";

afterEach(cleanup);

const profile = {
  name: "jon890",
  handle: "@jon890",
  bio: "소개 한 줄",
  avatarUrl: "https://avatars.githubusercontent.com/u/1",
  htmlUrl: "https://github.com/jon890",
  publicRepos: 12,
  followers: 3,
};

describe("쓰는 사람", () => {
  it("GitHub 에서 받은 소개와 수를 보인다", () => {
    const { container } = render(<ProfileCard {...profile} />);
    expect(screen.getByText("소개 한 줄")).toBeTruthy();
    expect(screen.getByText("공개 저장소 12개")).toBeTruthy();
    expect(screen.getByText("팔로워 3명")).toBeTruthy();
    expect(container.querySelector("img")).not.toBeNull();
  });

  it("GitHub 조회가 실패하면 0 을 실제 수처럼 보이지 않고 이름과 링크는 남긴다", () => {
    render(<ProfileCard {...profile} bio="" avatarUrl={null} publicRepos={0} followers={0} />);
    expect(screen.queryByText(/저장소|팔로워/)).toBeNull();
    expect(screen.getByRole("heading", { name: /jon890/ })).toBeTruthy();
    expect(screen.getByRole("link").getAttribute("href")).toBe("https://github.com/jon890");
  });
});

describe("블로그 현황", () => {
  it("글 수, 폴더 수와 한국 시간의 마지막 수정일을 보인다", () => {
    render(<SiteStats postCount={1296} categoryCount={18} lastSyncAt={new Date("2026-12-22T15:30:00Z")} />);
    expect(screen.getByText("1,296편")).toBeTruthy();
    expect(screen.getByText("18개")).toBeTruthy();
    expect(screen.getByText("2026년 12월 23일")).toBeTruthy();
  });

  it("글이 하나도 없으면 0 대신 안내를 보인다", () => {
    render(<SiteStats postCount={0} categoryCount={0} lastSyncAt={null} />);
    expect(screen.getByText("아직 올라온 글이 없습니다.")).toBeTruthy();
    expect(screen.queryByText(/0편/)).toBeNull();
  });
});
