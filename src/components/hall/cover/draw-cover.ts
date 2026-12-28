import { white } from "../drawing/colors";
import { fitAroundText, textObstacles } from "../drawing/composition";
import { IsometricPen, boxExtent, placeBox, type Placement, type SceneBox } from "../drawing/isometric";
import { boundsOf, createOutlinePainter } from "../drawing/outline";
import type { Painter, Point, Rect, Size } from "../drawing/painter";
import { createRandom, hashSeed } from "../drawing/random";
import { COVER_SCENES, pickCoverScene, type CoverSceneName } from "./scenes";

/** 글 그림 한 장을 정하는 값. 색과 장면은 주제 정보에서 받는다. */
export interface CoverSubject {
  title: string;
  /** 글 경로. 그림의 배치를 정하는 씨앗이다. */
  path: string;
  /** 바탕색 */
  background: string;
  /** 제목에서 개념을 찾지 못했을 때 쓸 장면 */
  topicScene: CoverSceneName;
}

export interface CoverFrame extends Size {
  /** 글이 놓이는 자리. 있으면 그림이 그 자리를 피하고, 없으면 가운데에 그린다. */
  keepClear?: readonly Rect[];
  /** 위쪽 메뉴처럼 그림이 들어가지 않을 높이 */
  topInset?: number;
}

const EDGE_MARGIN = 12;
const UNIT_PLACEMENT: Placement = { scale: 1, originX: 0, originY: 0 };

function drawScene(painter: Painter, subject: CoverSubject, placement: Placement): SceneBox {
  const pen = new IsometricPen(painter, placement);
  const seed = hashSeed(subject.path);
  const draw = COVER_SCENES[pickCoverScene(subject.title, subject.topicScene)];
  const box = draw(pen, createRandom(seed), createRandom(seed ^ 0x5bd1e995));
  pen.drawPlaced();
  return box;
}

function chooseCenter({ width, height }: Size, topInset: number, obstacles: readonly Rect[]): Point {
  const textTop = Math.min(...obstacles.map((rect) => rect.top));
  const textRight = Math.max(...obstacles.map((rect) => rect.right));
  const beside = { width: width - textRight, height: height - topInset };
  const above = { width, height: textTop - topInset };
  // 글 옆과 글 위 가운데 그림이 더 크게 들어가는 쪽을 고른다. 그림은 대략 가로가 세로의 1.6배다.
  const room = (space: Size) => Math.min(space.width, space.height * 1.6);
  return room(beside) >= room(above)
    ? [(Math.max(0, textRight) + width) / 2, (topInset + height) / 2]
    : [width / 2, (topInset + textTop) / 2];
}

function placeCover(subject: CoverSubject, frame: CoverFrame): Placement | null {
  const { width, height, keepClear = [], topInset = 0 } = frame;
  const outlinePainter = createOutlinePainter();
  const box = drawScene(outlinePainter, subject, UNIT_PLACEMENT);
  const outline = outlinePainter.toOutline();
  const extent = boxExtent(box);
  const obstacles = textObstacles(keepClear, frame);

  if (obstacles.length === 0) {
    const scale = Math.min((width * 0.86) / extent.width, (height * 0.84) / extent.height);
    const centered = placeBox(box, scale, [width / 2, height * 0.52]);
    const { left, top, right, bottom } = boundsOf(outline);
    return fitAroundText({
      outline,
      area: { left: 2, top: 2, right: width - 2, bottom: height - 2 },
      keepClear: [],
      // 장면 상자를 가운데에 둔 자리를 그대로 쓰되, 그림자가 잘리면 그만큼만 밀거나 줄인다.
      preferredCenter: [
        centered.originX + ((left + right) / 2) * scale,
        centered.originY + ((top + bottom) / 2) * scale,
      ],
      maxScale: scale,
    });
  }
  return fitAroundText({
    outline,
    area: {
      left: EDGE_MARGIN,
      top: topInset,
      right: width - EDGE_MARGIN,
      bottom: height - EDGE_MARGIN,
    },
    keepClear: obstacles,
    preferredCenter: chooseCenter(frame, topInset, obstacles),
    maxScale: (height * 0.9) / extent.height,
  });
}

/** 글 그림 한 장을 그린다. 같은 글과 같은 크기면 언제나 같은 그리기 명령을 낸다. */
export function drawCover(painter: Painter, subject: CoverSubject, frame: CoverFrame) {
  const { width, height } = frame;
  painter.polygon(
    [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ],
    { fill: subject.background },
  );

  const placement = placeCover(subject, frame);
  const gridPlacement = placement ?? { scale: height / 8, originX: width / 2, originY: height / 2 };
  new IsometricPen(painter, gridPlacement).floorGrid(frame, white(0.09));
  if (placement) drawScene(painter, subject, placement);
}
