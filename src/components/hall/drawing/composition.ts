import { boundsOf, outlineHitsRect } from "./outline";
import type { Placement } from "./isometric";
import type { Point, Rect, Size } from "./painter";

/** 글과 그림 사이에 남기는 간격 */
const TEXT_GAP = 14;
const SCALE_STEP = 0.95;
/** 가장 큰 크기의 이 비율까지 줄여도 자리가 없으면 그리지 않는다. */
const SMALLEST_RATIO = 0.12;
const COLUMNS = 24;
const ROWS = 14;

interface FitOptions {
  /** 원점 (0, 0), 한 칸 1px 로 잰 그림의 겉 모양 */
  outline: readonly Point[];
  /** 그림이 벗어나면 안 되는 자리 */
  area: Rect;
  /** 글이 놓인 자리 */
  keepClear: readonly Rect[];
  /** 그림의 가운데를 되도록 가까이 둘 자리 */
  preferredCenter: Point;
  maxScale: number;
}

const overlaps = (a: Rect, b: Rect) =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** 글이 놓인 자리 가운데 그림 틀에 걸치는 것만, 간격을 더해 돌려준다. */
export function textObstacles(keepClear: readonly Rect[], { width, height }: Size): Rect[] {
  const frame = { left: 0, top: 0, right: width, bottom: height };
  return keepClear
    .filter((rect) => overlaps(rect, frame))
    .map(({ left, top, right, bottom }) => ({
      left: left - TEXT_GAP,
      top: top - TEXT_GAP,
      right: right + TEXT_GAP,
      bottom: bottom + TEXT_GAP,
    }));
}

const move = (outline: readonly Point[], { scale, originX, originY }: Placement): Point[] =>
  outline.map(([x, y]) => [originX + x * scale, originY + y * scale] as const);

export function hitsText(outline: readonly Point[], placement: Placement, obstacles: readonly Rect[]) {
  const moved = move(outline, placement);
  return obstacles.some((rect) => outlineHitsRect(moved, rect));
}

/**
 * 글에 닿지 않는 자리 가운데 그림을 가장 크게 놓을 자리를 찾는다.
 * 큰 크기부터 줄여 가며, 같은 크기에서는 preferredCenter 에 가까운 자리를 고른다.
 */
export function fitAroundText({
  outline,
  area,
  keepClear,
  preferredCenter,
  maxScale,
}: FitOptions): Placement | null {
  if (outline.length === 0) return null;
  const unit = boundsOf(outline);
  const unitWidth = unit.right - unit.left;
  const unitHeight = unit.bottom - unit.top;
  const areaWidth = area.right - area.left;
  const areaHeight = area.bottom - area.top;
  const largest = Math.min(maxScale, areaWidth / unitWidth, areaHeight / unitHeight);
  if (!(largest > 0)) return null;

  for (let scale = largest; scale >= maxScale * SMALLEST_RATIO; scale *= SCALE_STEP) {
    const freeX = areaWidth - unitWidth * scale;
    const freeY = areaHeight - unitHeight * scale;
    const preferredLeft = preferredCenter[0] - area.left - (unitWidth * scale) / 2;
    const preferredTop = preferredCenter[1] - area.top - (unitHeight * scale) / 2;
    const candidates: { distance: number; placement: Placement }[] = [];
    for (let column = -1; column <= COLUMNS; column++) {
      for (let row = -1; row <= ROWS; row++) {
        // -1 은 원하는 자리 그대로, 나머지는 놓을 수 있는 범위를 고르게 나눈 자리다.
        const left = column < 0 ? Math.max(0, Math.min(freeX, preferredLeft)) : (freeX * column) / COLUMNS;
        const top = row < 0 ? Math.max(0, Math.min(freeY, preferredTop)) : (freeY * row) / ROWS;
        candidates.push({
          distance: Math.hypot(left - preferredLeft, top - preferredTop),
          placement: {
            scale,
            originX: area.left + left - unit.left * scale,
            originY: area.top + top - unit.top * scale,
          },
        });
      }
    }
    candidates.sort((a, b) => a.distance - b.distance);
    const found = candidates.find(({ placement }) => !hitsText(outline, placement, keepClear));
    if (found) return found.placement;
  }
  return null;
}
