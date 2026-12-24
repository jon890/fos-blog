import type { Painter, Point } from "./painter";

/** 캔버스 2D 에서 실제로 쓰는 동작만 받는다. 테스트가 같은 모양의 가짜를 넣을 수 있다. */
export type CanvasContext = Pick<
  CanvasRenderingContext2D,
  | "beginPath"
  | "moveTo"
  | "lineTo"
  | "closePath"
  | "fill"
  | "stroke"
  | "fillStyle"
  | "strokeStyle"
  | "lineWidth"
  | "lineJoin"
  | "lineCap"
  | "globalAlpha"
>;

export function createCanvasPainter(context: CanvasContext): Painter {
  const trace = (points: readonly Point[]) => {
    context.beginPath();
    points.forEach(([x, y], index) => {
      if (index === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    });
  };
  const stroke = (color: string, lineWidth: number) => {
    context.strokeStyle = color;
    context.lineWidth = lineWidth;
    context.lineJoin = "round";
    context.lineCap = "round";
    context.stroke();
  };

  return {
    polygon(points, { fill, stroke: strokeColor, lineWidth = 1 }) {
      trace(points);
      context.closePath();
      if (fill) {
        context.fillStyle = fill;
        context.fill();
      }
      if (strokeColor) stroke(strokeColor, lineWidth);
    },
    polyline(points, color, lineWidth) {
      trace(points);
      stroke(color, lineWidth);
    },
    setOpacity(opacity) {
      context.globalAlpha = opacity;
    },
  };
}
