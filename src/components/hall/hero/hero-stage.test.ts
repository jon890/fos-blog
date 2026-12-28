import { describe, expect, it, vi } from "vitest";
import type { Rect } from "../drawing/painter";
import { TOPICS, coversRect, createPosts, createRecorder, pointsOf } from "../test-support";
import { HeroStage } from "./hero-stage";
import type { HeroLabel, HeroProgress, HeroSceneName } from "./types";

const SCENES: HeroSceneName[] = ["find", "pile", "queue"];
const SIZE = { width: 1440, height: 780 };

function setup({ count = 296, reducedMotion = false } = {}) {
  const callbacks = new Map<number, (timestamp: number) => void>();
  let handle = 0;
  let now = 0;
  const still = createRecorder();
  const moving = createRecorder();
  const clearStill = vi.spyOn(still.surface, "clear");
  const progress: HeroProgress[] = [];
  const labels: (HeroLabel | null)[] = [];
  const stage = new HeroStage({
    posts: createPosts(count),
    topics: TOPICS,
    still: still.surface,
    moving: moving.surface,
    clock: {
      request: (callback) => {
        callbacks.set(++handle, callback);
        return handle;
      },
      cancel: (cancelled) => void callbacks.delete(cancelled),
    },
    reducedMotion,
    onProgress: (next) => void progress.push(next),
    onLabel: (label) => void labels.push(label),
  });
  /** 예약된 프레임만 실행한다. 실제로 실행한 수를 돌려준다. */
  const run = (seconds: number) => {
    let ran = 0;
    for (let frame = 0; frame < seconds * 60; frame++) {
      now += 1000 / 60;
      const due = [...callbacks.values()];
      callbacks.clear();
      due.forEach((callback) => callback(now));
      ran += due.length;
    }
    return ran;
  };
  const wait = (seconds: number) => void (now += seconds * 1000);
  const last = () => progress[progress.length - 1];
  return { stage, still, moving, clearStill, progress, labels, callbacks, run, wait, last };
}

function start(name: HeroSceneName, options?: Parameters<typeof setup>[0], keepClear: Rect[] = []) {
  const context = setup(options);
  context.stage.show(name);
  context.stage.resize(SIZE, keepClear);
  context.stage.setActive(true);
  return context;
}

describe("첫 화면 그림", () => {
  it.each(SCENES)("%s: 같은 시간을 흘리면 같은 명령이 나온다", (name) => {
    const [first, second] = [start(name), start(name)];
    first.run(4);
    second.run(4);
    expect(second.still.commands).toEqual(first.still.commands);
    expect(second.moving.commands).toEqual(first.moving.commands);
    expect(second.progress).toEqual(first.progress);
  });

  it.each(SCENES.flatMap((name) => [0, 1, 1000].map((count) => [name, count] as const)))(
    "%s: 글이 %i편이어도 깨진 좌표 없이 그린다",
    (name, count) => {
      const { run, still, moving } = start(name, { count });
      run(3);
      expect(still.commands.length).toBeGreaterThan(0);
      for (const [x, y] of pointsOf([...still.commands, ...moving.commands])) {
        expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
      }
    },
  );

  it("글이 없으면 진행 상황을 알리지 않고 조작도 무시한다", () => {
    const { stage, run, progress } = start("find", { count: 0 });
    stage.findNext();
    expect(stage.pointAt(900, 400)).toBeNull();
    run(8);
    stage.show("pile");
    run(8);
    expect(progress).toEqual([]);
  });

  it("상자가 다 올라온 뒤에는 멈춰 있는 것을 다시 그리지 않는다", () => {
    const { run, clearStill } = start("queue");
    run(2);
    const drawn = clearStill.mock.calls.length;
    run(3);
    expect(clearStill.mock.calls.length).toBe(drawn);
  });

  it.each(SCENES)("%s: 옆에 놓인 글을 피해 그린다", (name) => {
    const text: Rect[] = [
      { left: 32, top: 137, right: 528, bottom: 262 },
      { left: 32, top: 285, right: 454, bottom: 345 },
      { left: 32, top: 400, right: 384, bottom: 736 },
    ];
    const { stage, run, still } = start(name, undefined, text);
    stage.resize({ width: 1000, height: 780 }, text);
    run(3);
    const art = still.commands.filter(
      (command) => command.type !== "polyline" || command.color !== "rgba(255,255,255,0.075)",
    );
    for (const rect of text) expect(coversRect(art, rect)).toBe(false);
  });
});

describe("글 찾기", () => {
  it.each([
    [5, 1],
    [60, 2],
    [296, 3],
    [1000, 4],
  ])("글이 %i편이면 페이지를 한 장씩 모두 %i장 읽고 글을 찾는다", (count, depth) => {
    const { run, progress, labels } = start("find", { count });
    run(6);
    const pages = progress.map((next) => next.kind === "find" && next.pagesRead);
    expect(pages.slice(0, depth)).toEqual(Array.from({ length: depth }, (_, page) => page + 1));
    expect(progress[0]).toMatchObject({ kind: "find", depth, post: { href: "/posts/0" } });
    expect(labels[labels.length - 1]).toMatchObject({
      target: { kind: "post", post: { href: "/posts/0" } },
      opacity: 1,
    });
  });

  it("다른 글 찾기를 누르면 다른 글을 뿌리부터 다시 찾는다", () => {
    const { stage, run, last } = start("find");
    run(4);
    stage.findNext();
    expect(last()).toMatchObject({ kind: "find", pagesRead: 1, post: { href: "/posts/7" } });
  });

  it("이름표를 보고 있으면 다음 글로 넘어가지 않고, 눈을 떼면 넘어간다", () => {
    const { stage, run, last } = start("find");
    stage.holdLabel(true);
    run(20);
    expect(last()).toMatchObject({ post: { href: "/posts/0" } });
    stage.holdLabel(false);
    run(1);
    expect(last()).toMatchObject({ post: { href: "/posts/7" } });
  });

  it("랙 위의 자리를 가리키면 그 서랍의 글을 알려 준다", () => {
    const { stage, run, labels } = start("find");
    run(4);
    const target = stage.pointAt(1000, 520);
    expect(target?.kind).toBe("post");
    run(0.1);
    expect(labels[labels.length - 1]).toEqual({ target, x: 1020, y: 540, opacity: 1 });
    expect(stage.pointAt(5, 5)).toBeNull();
  });
});

describe("쌓인 기록", () => {
  it("한 달씩 넘어가며 그달에 쓴 글 수를 알린다", () => {
    const { run, progress } = start("pile", { count: 40 });
    run(12);
    const months = progress.flatMap((next) => (next.kind === "pile" ? [[next.month, next.count]] : []));
    expect(months.slice(0, 5)).toEqual([
      ["2024-01", 11],
      ["2024-02", 9],
      ["2024-03", 11],
      ["2024-04", 9],
      ["2024-01", 11],
    ]);
  });

  it("더미를 가리키면 주제와 달, 그 더미의 글 수를 알려 준다", () => {
    const { stage, run } = start("pile", { count: 1 });
    run(2);
    let target = null;
    for (let x = 600; x < 1300 && !target; x += 10) {
      for (let y = 200; y < 700 && !target; y += 10) target = stage.pointAt(x, y);
    }
    expect(target).toEqual({ kind: "month", topic: TOPICS[0], month: "2024-01", count: 1 });
  });
});

describe("밀린 요청", () => {
  it("DB 를 느리게 만들면 대기 수가 차고 거절 수가 늘어난다고 알린다", () => {
    const { stage, run, last } = start("queue");
    run(5);
    expect(last()).toMatchObject({ kind: "queue", rejected: 0, databaseSlow: false });
    stage.setDatabaseSlow(true);
    run(12);
    const slow = last();
    expect(slow).toMatchObject({ databaseSlow: true, working: 6 });
    if (slow.kind !== "queue") throw new Error("밀린 요청의 진행 상황이 아니다");
    expect(slow.rejected).toBeGreaterThan(0);
    run(4);
    expect(last()).toMatchObject({ kind: "queue" });
    expect((last() as typeof slow).rejected).toBeGreaterThan(slow.rejected);
  });
});

describe("시작과 멈춤", () => {
  it("보이지 않으면 예약을 남기지 않고, 다시 보이면 멈춘 곳에서 이어 간다", () => {
    const { stage, run, wait, callbacks, last } = start("find");
    run(1.5);
    expect(stage.running).toBe(true);
    stage.setActive(false);
    expect(callbacks.size).toBe(0);
    const paused = last();
    wait(60);
    expect(run(2)).toBe(0);
    stage.setActive(true);
    run(0.05);
    expect(last()).toEqual(paused);
    run(4);
    expect(last()).toMatchObject({ pagesRead: 3, post: { href: "/posts/0" } });
  });

  it("보이기 전에는 그리지 않는다", () => {
    const { stage, still, callbacks } = setup();
    stage.show("find");
    stage.resize(SIZE, []);
    expect(callbacks.size).toBe(0);
    expect(still.commands).toEqual([]);
  });

  it.each(SCENES)("%s: 움직임을 줄이면 마지막 모습 한 장만 그린다", (name) => {
    const { run, stage, moving } = start(name, { reducedMotion: true });
    expect(run(3)).toBe(1);
    expect(moving.commands.length).toBeGreaterThan(0);
    expect(stage.running).toBe(false);
  });

  it("움직임을 줄인 채 조작하면 결과의 마지막 모습을 한 번 더 그린다", () => {
    const { stage, run, last } = start("find", { reducedMotion: true });
    run(1);
    expect(last()).toMatchObject({ pagesRead: 3, post: { href: "/posts/0" } });
    stage.findNext();
    expect(run(1)).toBe(1);
    expect(last()).toMatchObject({ pagesRead: 3, post: { href: "/posts/7" } });
    stage.show("queue");
    stage.setDatabaseSlow(true);
    expect(run(1)).toBe(1);
    const slow = last();
    expect(slow.kind === "queue" && slow.rejected).toBeGreaterThan(0);
  });

  it("움직임 줄이기를 도중에 켜면 멈추고, 끄면 다시 움직인다", () => {
    const { stage, run } = start("queue");
    run(2);
    stage.setReducedMotion(true);
    expect(run(2)).toBe(1);
    stage.setReducedMotion(false);
    expect(run(1)).toBe(60);
  });

  it("치우면 예약이 남지 않고 다시 시작하지도 않는다", () => {
    const { stage, run, callbacks } = start("queue");
    run(1);
    stage.dispose();
    stage.findNext();
    expect(callbacks.size).toBe(0);
    expect(run(1)).toBe(0);
  });
});
