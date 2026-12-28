import type { IsometricPen, SpacePoint } from "../../src/components/hall/drawing/isometric";

/** 물체의 놓는 자리. x 는 오른쪽 아래, y 는 왼쪽 아래, z 는 위쪽이고 가장 뒤쪽 아래 모서리를 가리킨다. */
export type At = SpacePoint;
/** x, y, z 방향의 크기 */
export type Extent = readonly [width: number, depth: number, height: number];
export type Draw = (pen: IsometricPen) => void;

interface Solid {
  from: Extent;
  to: Extent;
  draw: Draw;
}

const TOUCHING = 1e-6;
const AXES = [0, 1, 2] as const;

const isBehind = (a: Solid, b: Solid) => AXES.some((axis) => a.to[axis] <= b.from[axis] + TOUCHING);
const depthOf = ({ from, to }: Solid) => AXES.reduce<number>((sum, axis) => sum + from[axis] + to[axis], 0);

/**
 * 뒤에 있는 물체부터 늘어놓는다.
 * 가운데 자리의 깊이만 견주면 긴 판과 작은 상자의 순서가 뒤집히므로, 두 물체를 가르는 면으로 앞뒤를 정한다.
 */
function sortBackToFront(solids: readonly Solid[]): Solid[] {
  const rest = [...solids].sort((a, b) => depthOf(a) - depthOf(b));
  const visited = new Set<Solid>();
  const sorted: Solid[] = [];
  const visit = (solid: Solid) => {
    if (visited.has(solid)) return;
    visited.add(solid);
    for (const other of rest) {
      if (other !== solid && isBehind(other, solid) && !isBehind(solid, other)) visit(other);
    }
    sorted.push(solid);
  };
  rest.forEach(visit);
  return sorted;
}

/** 장면이 놓은 것을 모아 두었다가 바닥, 그림자, 물체, 공중의 순서로 그린다. */
export class Stage {
  private readonly ground: Draw[] = [];
  private readonly shadows: Draw[] = [];
  private readonly solids: Solid[] = [];
  private readonly air: Draw[] = [];

  onGround(draw: Draw) {
    this.ground.push(draw);
  }

  addSolid([x, y, z = 0]: At, [width, depth, height]: Extent, draw: Draw) {
    this.solids.push({ from: [x, y, z], to: [x + width, y + depth, z + height], draw });
  }

  /** 바닥에 닿은 물체의 그림자. 다른 물체 위에 놓인 것은 그림자가 없다. */
  castShadow([x, y, z = 0]: At, [width, depth, height]: Extent) {
    if (z === 0) this.shadows.push((pen) => pen.shadow(x, y, width, depth, height));
  }

  /** 모든 물체보다 앞에 그린다. */
  inAir(draw: Draw) {
    this.air.push(draw);
  }

  paint(pen: IsometricPen) {
    const solids = sortBackToFront(this.solids).map(({ draw }) => draw);
    for (const draw of [...this.ground, ...this.shadows, ...solids, ...this.air]) draw(pen);
  }
}
