import { describe, expect, it } from "vitest";
import type { Rect } from "../drawing/painter";
import { coversRect, createRecorder, pointsOf } from "../test-support";
import { drawCover, type CoverFrame, type CoverSubject } from "./draw-cover";
import { COVER_SCENES, pickCoverScene, type CoverSceneName } from "./scenes";

const SCENE_NAMES = Object.keys(COVER_SCENES) as CoverSceneName[];
const CARD: CoverFrame = { width: 184, height: 124 };

const subject = (overrides: Partial<CoverSubject> = {}): CoverSubject => ({
  title: "제목",
  path: "database/a.md",
  background: "#1c47b0",
  topicScene: "tree",
  ...overrides,
});

function record(target: CoverSubject, frame: CoverFrame = CARD) {
  const { commands, painter } = createRecorder();
  drawCover(painter, target, frame);
  return commands;
}

/** 바탕과 바닥 눈금을 뺀 그림 */
const artOf = (commands: ReturnType<typeof record>) =>
  commands.slice(1).filter((command) => command.type !== "polyline" || command.color !== "rgba(255,255,255,0.09)");

describe("장면 고르기", () => {
  it("제목에 아는 개념이 있으면 주제와 상관없이 그 개념의 장면을 고른다", () => {
    expect(pickCoverScene("Kafka 파티션 설계", "desk")).toBe("log");
    expect(pickCoverScene("MySQL 복합 인덱스 완전 정복", "desk")).toBe("tree");
  });

  it("제목에 아는 개념이 없으면 주제가 정한 장면을 쓴다", () => {
    expect(pickCoverScene("올해를 돌아보며", "layers")).toBe("layers");
  });
});

describe("글 그림", () => {
  it.each(SCENE_NAMES)("%s: 같은 글을 다시 그리면 같은 명령이 나온다", (topicScene) => {
    expect(record(subject({ topicScene }))).toEqual(record(subject({ topicScene })));
  });

  it.each(SCENE_NAMES)("%s: 같은 주제의 글 60편이 모두 다른 그림을 갖는다", (topicScene) => {
    const pictures = Array.from({ length: 60 }, (_, index) =>
      JSON.stringify(record(subject({ topicScene, path: `database/post-${index}.md` }))),
    );
    expect(new Set(pictures).size).toBe(60);
  });

  it("바탕은 인자로 받은 색으로 칠한다", () => {
    expect(record(subject({ background: "#0e665f" }))[0]).toMatchObject({ style: { fill: "#0e665f" } });
  });

  it.each([
    [104, 88],
    [184, 124],
    [780, 355],
  ])("%i×%i 칸에서 그림이 칸을 벗어나지 않는다", (width, height) => {
    for (const topicScene of SCENE_NAMES) {
      for (const [x, y] of pointsOf(artOf(record(subject({ topicScene }), { width, height })))) {
        expect(x).toBeGreaterThan(-1);
        expect(x).toBeLessThan(width + 1);
        expect(y).toBeGreaterThan(-1);
        expect(y).toBeLessThan(height + 1);
      }
    }
  });
});

describe("글이 놓인 자리 피하기", () => {
  /** 넓으면 왼쪽 56%, 좁으면 아래쪽에 놓인 네 줄짜리 제목 */
  function headerFrame(width: number) {
    const beside = width >= 900;
    const height = beside ? 510 : 570;
    const right = beside ? 32 + (width - 64) * 0.56 : width - 32;
    const keepClear: Rect[] = [0, 1, 2, 3].map((line) => ({
      left: 32,
      top: height - 370 + line * 70,
      right: right - line * 40,
      bottom: height - 300 + line * 70,
    }));
    return { width, height, keepClear, topInset: 72 };
  }

  it("600px 부터 1440px 까지 어느 폭에서도 그림이 제목에 닿지 않는다", () => {
    for (let width = 600; width <= 1440; width += 40) {
      const frame = headerFrame(width);
      for (const topicScene of SCENE_NAMES) {
        const art = artOf(record(subject({ topicScene }), frame));
        expect(art.length, `${topicScene} ${width}px 에 그림이 있다`).toBeGreaterThan(5);
        for (const rect of frame.keepClear) {
          expect(coversRect(art, rect), `${topicScene} ${width}px`).toBe(false);
        }
      }
    }
  });

  it("글이 칸을 모두 차지하면 바탕과 눈금만 그린다", () => {
    const frame = { width: 400, height: 200, keepClear: [{ left: 0, top: 0, right: 400, bottom: 200 }] };
    expect(artOf(record(subject(), frame))).toEqual([]);
  });
});
