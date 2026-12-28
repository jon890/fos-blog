import {
  AMBER_LAMP,
  BLUE_LAMP,
  MATERIALS,
  RED_LAMP,
  TRACE_COLOR,
  black,
  white,
  type MaterialName,
} from "../../src/components/hall/drawing/colors";
import { IsometricPen, type SpacePoint } from "../../src/components/hall/drawing/isometric";
import type { At, Draw, Extent, Stage } from "./stage";

type Axis = "x" | "y";
type Vector = readonly [x: number, y: number, z: number];

const LAMPS = { amber: AMBER_LAMP, blue: BLUE_LAMP, red: RED_LAMP, off: "" } as const;
type Lamp = keyof typeof LAMPS;

const INK = MATERIALS.ink.front;
const LINES = { white: "#ffffff", amber: TRACE_COLOR, red: MATERIALS.red.top, ink: INK } as const;
/** dim 은 바탕보다 조금 밝은 색이다. 눈에 덜 띄어야 하는 길에 쓴다. */
type LineColor = keyof typeof LINES | "dim";

interface PathOptions {
  color?: LineColor;
  width?: number;
  /** 끝에 화살촉을 붙일지 */
  head?: boolean;
}

/** 장면 파일은 타입 검사를 거치지 않으므로, 잘못 적은 이름을 그릴 때 알려 준다. */
function pick<T extends object, K extends keyof T>(table: T, name: K, what: string): T[K] {
  if (!Object.hasOwn(table, name)) {
    throw new Error(`${what} "${String(name)}" 은 없다. 쓸 수 있는 값: ${Object.keys(table).join(", ")}`);
  }
  return table[name];
}

/** 색을 하나만 주면 모두 같은 색, 여럿 주면 차례대로 쓰고 모자라면 마지막 색을 이어 쓴다. */
const colorAt = (color: MaterialName | readonly MaterialName[], index: number): MaterialName =>
  typeof color === "string" ? color : color[Math.min(index, color.length - 1)];

/** 바탕색에 흰색이나 검은색을 섞는다. 반투명으로 겹치면 갈림길에서 색이 진해져 미리 섞어 둔다. */
function mix(background: string, target: 0 | 255, ratio: number): string {
  const channels = [1, 3, 5].map((start) => parseInt(background.slice(start, start + 2), 16));
  return `#${channels
    .map((value) =>
      Math.round(value + (target - value) * ratio)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

const toVector = ([x, y, z = 0]: SpacePoint): Vector => [x, y, z];
const shift = (from: Vector, direction: Vector, distance: number): Vector => [
  from[0] + direction[0] * distance,
  from[1] + direction[1] * distance,
  from[2] + direction[2] * distance,
];

function directionOf(from: Vector, to: Vector): Vector {
  const length = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  if (length === 0) throw new Error("길이나 화살표에 같은 점이 잇달아 있다");
  return [(to[0] - from[0]) / length, (to[1] - from[1]) / length, (to[2] - from[2]) / length];
}

/** 화살촉이 놓이는 면. 바닥 길은 바닥에 눕고, 공중의 화살표는 지나온 방향을 따라 선다. */
function headSpread(points: readonly Vector[], flat: boolean): Vector {
  const direction = directionOf(points[points.length - 2], points[points.length - 1]);
  if (flat) return [-direction[1], direction[0], 0];
  const flatness = Math.hypot(direction[0], direction[1]);
  if (flatness > 1e-6) {
    const rise = direction[2] / flatness;
    return [-direction[0] * rise, -direction[1] * rise, flatness];
  }
  if (points.length < 3) return [1, 0, 0];
  const [x, y] = directionOf(points[points.length - 3], points[points.length - 2]);
  return x === 0 && y === 0 ? [1, 0, 0] : [x, y, 0];
}

function pathDrawing(source: readonly SpacePoint[], width: number, head: boolean, flat: boolean) {
  if (source.length < 2) throw new Error("길과 화살표에는 점이 두 개 이상 있어야 한다");
  const points = source.map(toVector);
  if (!head)
    return (pen: IsometricPen, color: string, grow: number) => pen.line(points, color, pen.scale * (width + grow));

  const tip = points[points.length - 1];
  const direction = directionOf(points[points.length - 2], tip);
  const spread = headSpread(points, flat);
  const base = shift(tip, direction, -width * 2.6);
  const triangle = [tip, shift(base, spread, width * 1.7), shift(base, spread, -width * 1.7)];
  const line = [...points.slice(0, -1), shift(base, direction, width * 0.4)];
  return (pen: IsometricPen, color: string, grow: number) => {
    pen.line(line, color, pen.scale * (width + grow));
    pen.painter.polygon(
      triangle.map((point) => pen.project(point)),
      {
        fill: color,
        stroke: color,
        lineWidth: Math.max(1, pen.scale * grow),
      },
    );
  };
}

/**
 * 장면 파일이 받는 도우미.
 * 그리는 순서와 그림자는 Stage 가 정하므로 장면은 무엇을 어디에 둘지만 적는다.
 */
export function createKit(stage: Stage, background: string) {
  const lineColor = (name: LineColor) => (name === "dim" ? mix(background, 255, 0.3) : pick(LINES, name, "선 색"));
  const outlineColor = mix(background, 0, 0.45);

  const layer = (at: At, [width, depth, height]: Extent, color: MaterialName = "ivory", decorate?: Draw) => {
    const [x, y, z = 0] = at;
    pick(MATERIALS, color, "색");
    stage.addSolid(at, [width, depth, height], (pen) => {
      pen.box(x, y, z, width, depth, height, color);
      decorate?.(pen);
    });
  };

  const box = (at: At, size: Extent, color?: MaterialName, decorate?: Draw) => {
    layer(at, size, color, decorate);
    stage.castShadow(at, size);
  };

  /** 넓은 옆면에 홈이 있는 판 */
  const slab = (at: At, size: Extent, color: MaterialName = "ivory") => {
    const [x, y, z = 0] = at;
    const [width, depth, height] = size;
    box(at, size, color, (pen) => {
      const inset = Math.min(0.35, height * 0.15);
      for (let groove = 1; groove < 5; groove++) {
        const [grooveX, grooveY] =
          width < depth ? [x + width, y + (depth * groove) / 5] : [x + (width * groove) / 5, y + depth];
        pen.line(
          [
            [grooveX, grooveY, z + inset],
            [grooveX, grooveY, z + height - inset],
          ],
          black(0.16),
          pen.scale / 40,
        );
      }
    });
  };

  return {
    /** 상자 하나 */
    box: (at: At, size: Extent, color?: MaterialName) => box(at, size, color),

    /** 앞뒤로 늘어선 판. 모델의 층이나 처리 단계 */
    slabs(
      [x, y, z = 0]: At,
      size: Extent,
      count: number,
      {
        color = "ivory",
        gap = 0.5,
        along = "x",
      }: {
        color?: MaterialName | readonly MaterialName[];
        gap?: number;
        along?: Axis;
      } = {},
    ) {
      for (let index = 0; index < count; index++) {
        const offset = index * (gap + (along === "x" ? size[0] : size[1]));
        slab(along === "x" ? [x + offset, y, z] : [x, y + offset, z], size, colorAt(color, index));
      }
    },

    /** 위로 쌓은 층. 색은 아래부터 적고, height 는 한 층의 높이다. */
    stack([x, y, z = 0]: At, [width, depth, height]: Extent, colors: readonly MaterialName[]) {
      const step = height * 1.06;
      colors.forEach((color, level) => layer([x, y, z + level * step], [width, depth, height], color));
      stage.castShadow([x, y, z], [width, depth, step * colors.length]);
    },

    /** 서버나 일하는 주체. 불빛은 아래 서랍부터 적는다. */
    rack([x, y, z = 0]: At, [width, depth, height]: Extent, lamps: readonly Lamp[], color: MaterialName = "ivory") {
      pick(MATERIALS, color, "색");
      const drawers = lamps.map((lamp) => pick(LAMPS, lamp, "불빛"));
      stage.addSolid([x, y, z], [width, depth, height], (pen) => {
        // 랙을 그리는 코드는 바닥에서 시작하므로, 높은 자리의 랙은 원점을 올려 그린다.
        const { scale, originX, originY } = pen.placement;
        const raised = new IsometricPen(pen.painter, { scale, originX, originY: originY - z * scale });
        raised.rack(x, y, width, depth, height, drawers, color);
      });
      stage.castShadow([x, y, z], [width, depth, height]);
    },

    /** 바닥에 놓인 문서. count 를 늘리면 쌓인다. 줄은 글자 대신 막대로 그린다. */
    papers(
      [x, y, z = 0]: At,
      [width, depth]: readonly [width: number, depth: number],
      { count = 1, color = "ivory" }: { count?: number; color?: MaterialName | readonly MaterialName[] } = {},
    ) {
      const thickness = 0.16;
      const step = thickness * 1.5;
      for (let index = 0; index < count; index++) {
        const bottom = z + index * step;
        const top = bottom + thickness;
        layer([x, y, bottom], [width, depth, thickness], colorAt(color, index), (pen) => {
          if (index < count - 1) return;
          for (let row = 1; row < 5; row++) {
            const rowY = y + (depth * row) / 5;
            const end = row === 4 ? 0.55 : 0.84;
            pen.line(
              [
                [x + width * 0.16, rowY, top],
                [x + width * end, rowY, top],
              ],
              black(0.3),
              pen.scale * 0.07,
            );
          }
        });
      }
      stage.castShadow([x, y, z], [width, depth, step * count]);
    },

    /** 원통 저장소. levels 는 쌓은 원판 수다. */
    storage(
      [x, y, z = 0]: At,
      [diameter, height]: readonly [diameter: number, height: number],
      { levels = 3, color = "ivory" }: { levels?: number; color?: MaterialName | readonly MaterialName[] } = {},
    ) {
      const step = height / levels;
      const radius = diameter / 2;
      for (let level = 0; level < levels; level++) {
        const material = colorAt(color, level);
        const bottom = z + level * step;
        pick(MATERIALS, material, "색");
        stage.addSolid([x, y, bottom], [diameter, diameter, step], (pen) =>
          pen.disk(x + radius, y + radius, bottom, radius, step * 0.84, material),
        );
      }
      // 그림자가 둥근 바닥에서 떨어지지 않게 원 안에 드는 상자로 드리운다.
      const inset = radius * (1 - Math.SQRT1_2);
      const side = diameter - inset * 2;
      stage.castShadow([x + inset, y + inset, z], [side, side, height]);
    },

    /** 크기를 견주는 막대. x 방향으로 늘어놓는다. */
    bars(
      [x, y, z = 0]: At,
      heights: readonly number[],
      {
        size = 1,
        gap = 0.5,
        color = "ivory",
      }: {
        size?: number;
        gap?: number;
        color?: MaterialName | readonly MaterialName[];
      } = {},
    ) {
      heights.forEach((height, index) =>
        box([x + index * (size + gap), y, z], [size, size, height], colorAt(color, index)),
      );
    },

    /** 길을 가로지르는 문. across 는 지나가는 길의 방향이고, 닫으면 문짝이 길을 막는다. */
    gate(
      [x, y, z = 0]: At,
      [span, height]: readonly [span: number, height: number],
      {
        across = "x",
        closed = false,
        color = "ivory",
        door = "red",
      }: {
        across?: Axis;
        closed?: boolean;
        color?: MaterialName;
        door?: MaterialName;
      } = {},
    ) {
      const post = 0.45;
      const part = (from: number, length: number, bottom: number, tall: number, material: MaterialName) =>
        across === "x"
          ? box([x, y + from, z + bottom], [post, length, tall], material)
          : box([x + from, y, z + bottom], [length, post, tall], material);
      part(0, post, 0, height - post, color);
      part(span - post, post, 0, height - post, color);
      part(0, span, height - post, post, color);
      if (closed) part(post, span - post * 2, 0, height - post, door);
    },

    /** 바닥 칸. 묶음이나 경계를 나타낸다. */
    zone([x, y]: At, [width, depth]: readonly [width: number, depth: number], opacity = 0.16) {
      stage.onGround((pen) => pen.floor(x, y, width, depth, white(opacity)));
    },

    /** 바닥 길. 물체가 위를 덮는다. 갈림길은 같은 점에서 시작하는 길을 여러 번 그린다. */
    road(points: readonly At[], { color = "dim", width = 0.24, head = false }: PathOptions = {}) {
      const draw = pathDrawing(points, width, head, true);
      const fill = lineColor(color);
      stage.onGround((pen) => draw(pen, fill, 0));
    },

    /** 공중을 지나는 화살표. 언제나 물체 앞에 그리므로 물체보다 높은 z 로 지나가게 한다. */
    arrow(points: readonly At[], { color = "white", width = 0.26, head = true }: PathOptions = {}) {
      const draw = pathDrawing(points, width, head, false);
      const fill = lineColor(color);
      stage.inAir((pen) => {
        draw(pen, outlineColor, width * 0.7);
        draw(pen, fill, 0);
      });
    },

    /** 공중에 뜬 둥근 표시. check 는 통과, cross 는 실패, stop 은 막힘 */
    mark(at: At, kind: "check" | "cross" | "stop", size = 0.8) {
      const strokes = pick(
        {
          check: [
            [
              [-0.45, 0.02],
              [-0.12, 0.36],
              [0.48, -0.34],
            ],
          ],
          cross: [
            [
              [-0.36, -0.36],
              [0.36, 0.36],
            ],
            [
              [-0.36, 0.36],
              [0.36, -0.36],
            ],
          ],
          stop: [
            [
              [-0.48, 0],
              [0.48, 0],
            ],
          ],
        },
        kind,
        "표시",
      );
      const [disk, stroke] = kind === "check" ? [MATERIALS.amber.top, INK] : [MATERIALS.red.front, "#ffffff"];
      stage.inAir((pen) => {
        const [cx, cy] = pen.project(at);
        const unit = size * pen.scale;
        pen.dot(at, size * 1.16, "#ffffff");
        pen.dot(at, size, disk);
        for (const points of strokes) {
          pen.painter.polyline(
            points.map(([x, y]) => [cx + x * unit, cy + y * unit] as const),
            stroke,
            unit * 0.24,
          );
        }
      });
    },

    /** 위의 모양으로 그릴 수 없을 때 직접 그린다. 차지하는 범위를 적으면 앞뒤 순서와 그림자는 맞춰 준다. */
    custom(at: At, size: Extent, draw: Draw) {
      stage.addSolid(at, size, draw);
      stage.castShadow(at, size);
    },
  };
}

export type Kit = ReturnType<typeof createKit>;
