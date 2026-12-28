import { createRequire } from "node:module";
import { white } from "../../src/components/hall/drawing/colors";
import { IsometricPen, type Placement } from "../../src/components/hall/drawing/isometric";
import { boundsOf } from "../../src/components/hall/drawing/outline";
import type { Painter, Point, Rect } from "../../src/components/hall/drawing/painter";
import { createSvgPainter } from "../../src/components/hall/drawing/svg-painter";
import { TOPICS, type TopicKey } from "../../src/lib/category-meta";
import { createKit, type Kit } from "./kit";
import { Stage } from "./stage";

/** 장면 파일이 export default 로 내보내는 값 */
export interface Scene {
  /** 바탕색을 정하는 주제. 글의 첫 폴더 이름이고, 주제 표에 없는 폴더는 "etc" 로 적는다. */
  topic: TopicKey;
  draw(kit: Kit): void;
}

export const THUMBNAIL_SIZE = { width: 1600, height: 900 };
/** 글 목록에서 보이는 크기 */
export const LIST_SIZE = { width: 184, height: 104 };

const MARGIN = 72;
const MEASURE_SCALE = 100;

/** 선의 굵기까지 넣어 그림이 차지하는 범위를 잰다. */
function measure(stage: Stage): Rect {
  const points: Point[] = [];
  const add = (shape: readonly Point[], lineWidth: number) => {
    const half = lineWidth / 2;
    for (const [x, y] of shape) points.push([x - half, y - half], [x + half, y + half]);
  };
  const painter: Painter = {
    polygon: (shape, { stroke, lineWidth = 1 }) => add(shape, stroke ? lineWidth : 0),
    polyline: (shape, _color, lineWidth) => add(shape, lineWidth),
    setOpacity: () => {},
  };
  stage.paint(new IsometricPen(painter, { scale: MEASURE_SCALE, originX: 0, originY: 0 }));
  if (points.length === 0) throw new Error("장면에 그린 것이 없다");
  if (points.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y))) {
    throw new Error("좌표나 크기에 숫자가 아닌 값이 있다");
  }
  return boundsOf(points);
}

function fit({ left, top, right, bottom }: Rect): Placement {
  const { width, height } = THUMBNAIL_SIZE;
  const ratio = Math.min((width - MARGIN * 2) / (right - left), (height - MARGIN * 2) / (bottom - top));
  return {
    scale: MEASURE_SCALE * ratio,
    originX: width / 2 - ((left + right) / 2) * ratio,
    originY: height / 2 - ((top + bottom) / 2) * ratio,
  };
}

export interface RenderedScene {
  svg: string;
  /** 그림이 틀의 가로와 세로에서 차지하는 비율. 0 부터 1 까지 */
  coverage: { width: number; height: number };
}

/** 장면을 여백만 남기고 틀에 꽉 차게 그린다. */
export function renderSceneSvg(scene: Scene): RenderedScene {
  if (typeof scene?.draw !== "function")
    throw new Error("장면 파일은 topic 과 draw 를 export default 로 내보내야 한다");
  if (!Object.hasOwn(TOPICS, scene.topic)) {
    throw new Error(`주제 "${scene.topic}" 은 없다. 쓸 수 있는 값: ${Object.keys(TOPICS).join(", ")}`);
  }
  const background = TOPICS[scene.topic].color;
  const { width, height } = THUMBNAIL_SIZE;
  const stage = new Stage();
  scene.draw(createKit(stage, background));

  const bounds = measure(stage);
  const placement = fit(bounds);
  const painter = createSvgPainter(THUMBNAIL_SIZE);
  painter.polygon(
    [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
    ],
    { fill: background },
  );
  const pen = new IsometricPen(painter, placement);
  pen.floorGrid(THUMBNAIL_SIZE, white(0.07));
  stage.paint(pen);

  const ratio = placement.scale / MEASURE_SCALE;
  return {
    svg: painter.toSvg(),
    coverage: {
      width: ((bounds.right - bounds.left) * ratio) / width,
      height: ((bounds.bottom - bounds.top) * ratio) / height,
    },
  };
}

interface SharpImage {
  resize(width: number, height: number): SharpImage;
  png(options: { palette: boolean; quality: number; dither: number; effort: number }): SharpImage;
  toBuffer(): Promise<Buffer>;
}

/** sharp 는 Next.js 가 이미지 최적화에 쓰려고 함께 설치한다. 직접 의존성을 늘리지 않고 그것을 쓴다. */
function loadSharp(): (input: Buffer) => SharpImage {
  const nextPackage = createRequire(__filename).resolve("next/package.json");
  return createRequire(nextPackage)("sharp");
}

/** 색이 적은 그림이라 팔레트 PNG 로 줄인다. 점을 섞어 색을 흉내 내면 용량이 늘어 끈다. */
export function toPng(svg: string, { width, height } = THUMBNAIL_SIZE): Promise<Buffer> {
  return loadSharp()(Buffer.from(svg))
    .resize(width, height)
    .png({ palette: true, quality: 80, dither: 0, effort: 10 })
    .toBuffer();
}
