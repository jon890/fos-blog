import { MATERIALS, PANEL_COLOR, black, white, type MaterialName } from "./colors";
import type { Painter, Point, Size } from "./painter";

/** 바닥의 두 축(x 는 오른쪽 아래, y 는 왼쪽 아래)과 높이 z */
export type SpacePoint = readonly [x: number, y: number, z?: number];

/** 한 칸이 화면에서 차지하는 가로와 세로 비율 */
export const AXIS_X = 0.866;
export const AXIS_Y = 0.47;

/** 장면이 차지하는 바닥 범위와 높이 */
export interface SceneBox {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  height: number;
}

/** 장면의 원점이 놓이는 화면 자리와 한 칸의 크기 */
export interface Placement {
  scale: number;
  originX: number;
  originY: number;
}

/** 랙의 서랍 한 칸. 색은 불빛, 빈 글자열은 불이 꺼진 서랍, null 은 비어 있는 칸이다. */
export type Drawer = string | null;

const CIRCLE_STEPS = 64;
const SMALLEST_GRID_SCALE = 12;

function circle(cx: number, cy: number, rx: number, ry: number, from = 0, to = 2 * Math.PI): Point[] {
  const steps = Math.max(1, Math.round((CIRCLE_STEPS * (to - from)) / (2 * Math.PI)));
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = from + ((to - from) * index) / steps;
    return [cx + Math.cos(angle) * rx, cy + Math.sin(angle) * ry] as const;
  });
}

/** 상자를 비스듬히 내려다본 모습으로 그린다. */
export class IsometricPen {
  private placed: { depth: number; draw: () => void }[] = [];

  constructor(
    readonly painter: Painter,
    readonly placement: Placement,
  ) {}

  get scale() {
    return this.placement.scale;
  }

  /** 가는 선의 굵기. 그림이 작아도 0.5px 보다 가늘어지지 않는다. */
  private hairline(ratio: number) {
    return Math.max(0.5, this.scale / ratio);
  }

  project([x, y, z = 0]: SpacePoint): Point {
    const { scale, originX, originY } = this.placement;
    return [originX + (x - y) * AXIS_X * scale, originY + (x + y) * AXIS_Y * scale - z * scale];
  }

  private face(points: readonly SpacePoint[], color: string) {
    // 맞닿은 면 사이에 바탕이 비치지 않도록 같은 색으로 가장자리를 덮는다.
    this.painter.polygon(
      points.map((point) => this.project(point)),
      { fill: color, stroke: color, lineWidth: 0.6 },
    );
  }

  outline(points: readonly SpacePoint[], color: string, lineWidth: number) {
    this.painter.polygon(
      points.map((point) => this.project(point)),
      { stroke: color, lineWidth },
    );
  }

  line(points: readonly SpacePoint[], color: string, lineWidth: number) {
    this.painter.polyline(
      points.map((point) => this.project(point)),
      color,
      lineWidth,
    );
  }

  /** 왼쪽 아래를 보는 면 */
  frontFace(x0: number, x1: number, y: number, z0: number, z1: number, color: string) {
    this.face(
      [
        [x0, y, z0],
        [x1, y, z0],
        [x1, y, z1],
        [x0, y, z1],
      ],
      color,
    );
  }

  /** 오른쪽 아래를 보는 면 */
  private sideFace(x: number, y0: number, y1: number, z0: number, z1: number, color: string) {
    this.face(
      [
        [x, y0, z0],
        [x, y1, z0],
        [x, y1, z1],
        [x, y0, z1],
      ],
      color,
    );
  }

  topFace(x: number, y: number, width: number, depth: number, z: number, color: string) {
    this.face(
      [
        [x, y, z],
        [x + width, y, z],
        [x + width, y + depth, z],
        [x, y + depth, z],
      ],
      color,
    );
  }

  box(x: number, y: number, z: number, width: number, depth: number, height: number, material: MaterialName) {
    const { top, front, side } = MATERIALS[material];
    this.frontFace(x, x + width, y + depth, z, z + height, front);
    this.sideFace(x + width, y, y + depth, z, z + height, side);
    this.topFace(x, y, width, depth, z + height, top);
    this.line(
      [
        [x, y + depth, z + height],
        [x + width, y + depth, z + height],
        [x + width, y, z + height],
      ],
      white(0.5),
      this.hairline(60),
    );
  }

  shadow(x: number, y: number, width: number, depth: number, height: number) {
    const reach = height * 0.55;
    this.translucentFace(
      [
        [x + width, y],
        [x + width + reach, y - reach * 0.35],
        [x + width + reach, y + depth - reach * 0.35],
        [x + width, y + depth],
      ],
      "rgba(4,10,30,.24)",
    );
  }

  /** 반투명한 면. 가장자리를 덮으면 두 번 칠해져 진해지므로 채우기만 한다. */
  private translucentFace(points: readonly SpacePoint[], color: string) {
    this.painter.polygon(
      points.map((point) => this.project(point)),
      { fill: color },
    );
  }

  floor(x: number, y: number, width: number, depth: number, color: string) {
    this.translucentFace(
      [
        [x, y],
        [x + width, y],
        [x + width, y + depth],
        [x, y + depth],
      ],
      color,
    );
  }

  /** 원통. 상자처럼 빛을 받는 쪽과 그늘진 쪽을 두 색으로 나눈다. */
  disk(x: number, y: number, z: number, radius: number, height: number, material: MaterialName) {
    const { top, front, side } = MATERIALS[material];
    const [cx, cy] = this.project([x, y, z]);
    const rx = radius * Math.SQRT2 * AXIS_X * this.scale;
    const ry = radius * Math.SQRT2 * AXIS_Y * this.scale;
    const topY = cy - height * this.scale;
    const split = Math.PI * 0.4;
    const wall = (from: number, to: number, color: string) => {
      const lower = circle(cx, cy, rx, ry, from, to);
      const upper = circle(cx, topY, rx, ry, from, to).reverse();
      this.painter.polygon([...lower, ...upper], { fill: color, stroke: color, lineWidth: 0.6 });
    };
    wall(0, split, side);
    wall(split, Math.PI, front);
    this.painter.polygon(circle(cx, topY, rx, ry).slice(0, -1), {
      fill: top,
      stroke: white(0.5),
      lineWidth: this.hairline(60),
    });
  }

  dot(point: SpacePoint, radius: number, color: string) {
    const [cx, cy] = this.project(point);
    const size = radius * this.scale;
    this.painter.polygon(circle(cx, cy, size, size).slice(0, -1), { fill: color });
  }

  /** 뒤에 있는 것부터 그리도록 순서를 미뤄 둔다. drawPlaced() 가 실제로 그린다. */
  place(x: number, y: number, width: number, depth: number, draw: () => void) {
    this.placed.push({ depth: x + width / 2 + y + depth / 2, draw });
  }

  drawPlaced() {
    const placed = this.placed;
    this.placed = [];
    placed.sort((a, b) => a.depth - b.depth).forEach(({ draw }) => draw());
  }

  /** 서버 랙 하나. rise 가 1 보다 작으면 바닥에서 올라오는 중이라 서랍을 그리지 않는다. */
  rack(
    x: number,
    y: number,
    width: number,
    depth: number,
    height: number,
    drawers: readonly Drawer[],
    material: MaterialName = "ivory",
    rise = 1,
  ) {
    const top = height * rise;
    if (top < 0.05) return;
    this.box(x, y, 0, width, depth, top, material);
    if (rise < 1) return;

    const light = material === "ivory";
    const [drawerColor, edgeColor, labelColor] = light
      ? ["#cfc9b8", "#efeadc", "#857f6e"]
      : ["#333d49", "#475363", "#7c899a"];
    const bottom = 0.16;
    const step = (height - 0.14 - bottom) / Math.max(1, drawers.length);
    const left = x + width * 0.09;
    const right = x + width * 0.91;
    const front = y + depth;

    this.frontFace(left - 0.02, right + 0.02, front, bottom - 0.03, height - 0.12, PANEL_COLOR);
    drawers.forEach((lamp, index) => {
      if (lamp === null) return;
      const z = bottom + index * step;
      this.frontFace(left, right, front, z + step * 0.12, z + step * 0.94, drawerColor);
      this.frontFace(left, right, front, z + step * 0.74, z + step * 0.94, edgeColor);
      if (lamp) {
        this.frontFace(right - width * 0.2, right - width * 0.07, front, z + step * 0.34, z + step * 0.6, lamp);
      }
      this.frontFace(left + width * 0.07, left + width * 0.34, front, z + step * 0.38, z + step * 0.52, labelColor);
    });
    for (let vent = 1; vent < 5; vent++) {
      const ventY = y + (depth * vent) / 5;
      this.line(
        [
          [x + width * 0.2, ventY, top],
          [x + width * 0.8, ventY, top],
        ],
        black(0.16),
        this.hairline(45),
      );
    }
  }

  /** 바닥 눈금. 원점이 그림 틀 안 어디에 있어도 네 모서리까지 닿게 그린다. */
  floorGrid({ width, height }: Size, color: string) {
    const reach = Math.ceil((width / AXIS_X + height / AXIS_Y) / (2 * this.scale));
    // 그림이 아주 작아져도 눈금이 빽빽한 무늬가 되지 않게 칸을 건너뛴다.
    const step = Math.max(1, Math.ceil(SMALLEST_GRID_SCALE / this.scale));
    for (let at = -Math.ceil(reach / step) * step; at <= reach; at += step) {
      this.line(
        [
          [at, -reach],
          [at, reach],
        ],
        color,
        0.7,
      );
      this.line(
        [
          [-reach, at],
          [reach, at],
        ],
        color,
        0.7,
      );
    }
  }

  /** 랙 위를 지나는 전선 길 */
  tray(points: readonly (readonly [x: number, y: number])[], z: number) {
    const path = points.map(([x, y]) => [x, y, z] as const);
    this.line(path, "rgba(6,14,40,.35)", this.scale * 0.16);
    this.line(path, white(0.62), this.scale * 0.085);
  }
}

/** 장면 상자의 한가운데가 화면의 center 에 오도록 놓는다. */
export function placeBox(box: SceneBox, scale: number, center: Point): Placement {
  const middleX = (box.x0 + box.x1) / 2;
  const middleY = (box.y0 + box.y1) / 2;
  return {
    scale,
    originX: center[0] - (middleX - middleY) * AXIS_X * scale,
    originY: center[1] - (middleX + middleY) * AXIS_Y * scale + (box.height / 2) * scale,
  };
}

/** 한 칸이 1px 일 때 장면 상자의 화면 크기 */
export function boxExtent(box: SceneBox) {
  const span = box.x1 - box.x0 + box.y1 - box.y0;
  return { width: span * AXIS_X, height: span * AXIS_Y + box.height };
}

/** 상자의 겉 모양. 마우스가 상자 위에 있는지 볼 때 쓴다. */
export function boxOutline(pen: IsometricPen, x: number, y: number, width: number, depth: number, height: number) {
  return [
    pen.project([x, y + depth]),
    pen.project([x + width, y + depth]),
    pen.project([x + width, y]),
    pen.project([x + width, y, height]),
    pen.project([x, y, height]),
    pen.project([x, y + depth, height]),
  ];
}
