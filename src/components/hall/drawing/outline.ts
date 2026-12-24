import type { Painter, Point, Rect } from "./painter";

export interface OutlinePainter extends Painter {
  /** 지금까지 그린 모양을 모두 감싸는 볼록 다각형. 그린 것이 없으면 빈 배열이다. */
  toOutline(): Point[];
}

/** 그리지 않고 그림이 차지하는 자리만 잰다. 글과 겹치지 않는 자리를 고를 때 쓴다. */
export function createOutlinePainter(): OutlinePainter {
  const points: Point[] = [];
  return {
    polygon: (shape) => void points.push(...shape),
    polyline: (shape) => void points.push(...shape),
    setOpacity: () => {},
    toOutline: () => convexHull(points),
  };
}

const cross = (o: Point, a: Point, b: Point) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (sorted.length < 3) return sorted;
  const half = (source: readonly Point[]) => {
    const chain: Point[] = [];
    for (const point of source) {
      while (chain.length >= 2 && cross(chain[chain.length - 2], chain[chain.length - 1], point) <= 0) {
        chain.pop();
      }
      chain.push(point);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}

export function boundsOf(points: readonly Point[]): Rect {
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const [x, y] of points) {
    bounds.left = Math.min(bounds.left, x);
    bounds.top = Math.min(bounds.top, y);
    bounds.right = Math.max(bounds.right, x);
    bounds.bottom = Math.max(bounds.bottom, y);
  }
  return bounds;
}

/** 볼록 다각형과 직사각형이 겹치는지 본다. 어느 변으로도 둘을 가를 수 없으면 겹친 것이다. */
export function outlineHitsRect(outline: readonly Point[], rect: Rect): boolean {
  if (outline.length === 0) return false;
  const bounds = boundsOf(outline);
  if (
    bounds.right <= rect.left ||
    bounds.left >= rect.right ||
    bounds.bottom <= rect.top ||
    bounds.top >= rect.bottom
  ) {
    return false;
  }
  const corners: Point[] = [
    [rect.left, rect.top],
    [rect.right, rect.top],
    [rect.right, rect.bottom],
    [rect.left, rect.bottom],
  ];
  return outline.every((from, index) => {
    const to = outline[(index + 1) % outline.length];
    return corners.some((corner) => cross(from, to, corner) > 0);
  });
}

/** 점이 다각형 안에 있는지 본다. */
export function containsPoint(polygon: readonly Point[], x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i];
    const [xj, yj] = polygon[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
