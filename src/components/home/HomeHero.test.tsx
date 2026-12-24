// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useImperativeHandle } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { HeroArt } from "@/components/hall/HeroArt";
import type { HeroProgress } from "@/components/hall/hero/types";
import { HomeHero } from "./HomeHero";

type ArtProps = Parameters<typeof HeroArt>[0];

const art = vi.hoisted(() => ({ calls: [] as unknown[], findNext: vi.fn() }));
vi.mock("@/components/hall/HeroArt", () => ({
  HeroArt: (props: ArtProps) => {
    art.calls.push(props);
    useImperativeHandle(props.ref, () => ({ findNext: art.findNext }));
    return null;
  },
}));

const lastArt = () => art.calls[art.calls.length - 1] as ArtProps;
const report = (progress: HeroProgress) => act(() => lastArt().onProgress?.(progress));

const POST = { title: "복합 인덱스: 좌측 접두사", href: "/posts/database/a.md", topic: "database", date: "2026-04-18" };
const TOPICS = [{ key: "database", label: "데이터베이스", lamp: "#4f86ff" }];
const RELATED = { queue: { title: "커넥션 풀: 격리", href: "/posts/database/pool.md" } };

const renderHero = (props = {}) =>
  render(<HomeHero posts={[POST]} topics={TOPICS} depth={3} related={RELATED} {...props} />);

beforeEach(() => {
  art.calls = [];
  art.findNext.mockReset();
});
afterEach(cleanup);

describe("홈의 첫 화면", () => {
  it("글 수와 트리의 깊이로 설명을 쓴다", () => {
    const { rerender } = renderHero();
    expect(screen.getByText(/글 1편을 .* 페이지 세 장이면 찾습니다/)).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "뿌리 페이지",
      "중간 페이지",
      "리프 페이지",
    ]);
    rerender(<HomeHero posts={[POST]} topics={TOPICS} depth={1} related={{}} />);
    expect(screen.getByText(/페이지 한 장이면 찾습니다/)).toBeTruthy();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["리프 페이지"]);
  });

  it("읽은 페이지까지만 갈래와 날짜를 보인다", () => {
    renderHero();
    report({ kind: "find", post: POST, depth: 3, pagesRead: 2, branches: [4, 2] });
    const steps = () => screen.getAllByRole("listitem").map((item) => item.textContent);
    expect(steps()).toEqual(["뿌리 페이지4번째 갈래", "중간 페이지2번째 갈래", "리프 페이지"]);
    report({ kind: "find", post: POST, depth: 3, pagesRead: 3, branches: [4, 2] });
    expect(steps()[2]).toBe("리프 페이지2026-04-18");
  });

  it("진행 상황이 바뀌어 다시 그려도 그림에 같은 배열을 넘긴다", () => {
    renderHero();
    const first = lastArt();
    report({ kind: "find", post: POST, depth: 3, pagesRead: 1, branches: [1, 1] });
    fireEvent.click(screen.getByRole("tab", { name: "밀린 요청" }));
    expect(lastArt()).not.toBe(first);
    expect(lastArt().posts).toBe(first.posts);
    expect(lastArt().topics).toBe(first.topics);
    expect(lastArt().onProgress).toBe(first.onProgress);
  });

  it("다른 글 찾기를 누르면 그림이 다음 글을 찾는다", () => {
    renderHero();
    fireEvent.click(screen.getByRole("button", { name: "다른 글 찾기" }));
    expect(art.findNext).toHaveBeenCalledOnce();
  });

  it("DB를 느리게 만들기를 누르면 그림에 알리고, 늘어난 대기와 거절을 숫자로 보인다", () => {
    renderHero();
    fireEvent.click(screen.getByRole("tab", { name: "밀린 요청" }));
    fireEvent.click(screen.getByRole("button", { name: "DB를 느리게 만들기" }));
    expect(lastArt()).toMatchObject({ scene: "queue", databaseSlow: true });
    report({ kind: "queue", waiting: 12, working: 6, rejected: 17, averageSeconds: 5.55, databaseSlow: true });
    const values = screen.getAllByRole("definition").map((value) => value.textContent);
    expect(values).toEqual(["12", "6", "17", "5.5초"]);
    fireEvent.click(screen.getByRole("button", { name: "DB를 원래대로" }));
    expect(lastArt().databaseSlow).toBe(false);
  });

  it("쌓인 기록은 그달의 글 수와 가장 많이 읽힌 글로 가는 링크를 보인다", () => {
    renderHero();
    fireEvent.click(screen.getByRole("tab", { name: "쌓인 기록" }));
    report({ kind: "pile", month: "2026-03", count: 41, topPost: POST });
    expect(screen.getByRole("tabpanel").textContent).toContain("2026년 3월에 41편을 썼습니다.");
    expect(screen.getByRole("link", { name: "복합 인덱스" }).getAttribute("href")).toBe(POST.href);
  });

  it("그림을 다룬 글이 있을 때만 링크를 보인다", () => {
    renderHero();
    fireEvent.click(screen.getByRole("tab", { name: "밀린 요청" }));
    expect(screen.getByRole("link", { name: "커넥션 풀" }).getAttribute("href")).toBe(RELATED.queue.href);
    fireEvent.click(screen.getByRole("tab", { name: "쌓인 기록" }));
    expect(screen.queryByText("이 그림을 다룬 글:")).toBeNull();
  });

  it("화살표 키로 그림을 옮기면 초점도 따라가고 끝에서 처음으로 돌아온다", () => {
    renderHero();
    const press = (key: string) => fireEvent.keyDown(document.activeElement as Element, { key });
    screen.getByRole("tab", { name: "글 찾기" }).focus();
    press("ArrowLeft");
    expect(document.activeElement?.textContent).toBe("밀린 요청");
    expect(lastArt().scene).toBe("queue");
    press("ArrowRight");
    expect(document.activeElement?.textContent).toBe("글 찾기");
    expect(screen.getAllByRole("tab").map((tab) => tab.tabIndex)).toEqual([0, -1, -1]);
  });

  it("글이 없으면 글 수나 찾기 단추 없이 설명만 보인다", () => {
    renderHero({ posts: [], topics: [], depth: 1, related: {} });
    expect(screen.queryByRole("button", { name: "다른 글 찾기" })).toBeNull();
    expect(screen.getByRole("tabpanel").textContent).not.toContain("0편");
  });

  it("바뀌는 칸을 그림이 비워 두게 표시하고, 서버가 보낸 글에 제목과 설명이 있다", () => {
    const html = renderToStaticMarkup(<HomeHero posts={[POST]} topics={TOPICS} depth={3} related={{}} />);
    expect(html).toContain("data-hall-keep-clear");
    expect(html).toContain("왜 그렇게 돌아가는지");
    expect(html).toContain("B+Tree");
  });
});
