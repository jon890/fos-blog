import type { Painter, Point, Size } from "./painter";

const format = (value: number) => String(Math.round(value * 100) / 100);

const escapeAttribute = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function toPath(points: readonly Point[]): string {
  return points
    .map(([x, y], index) => `${index === 0 ? "M" : "L"}${format(x)} ${format(y)}`)
    .join("");
}

export interface SvgPainter extends Painter {
  toSvg(): string;
}

/** 서버에서 그림을 SVG 문자열로 만든다. DOM 을 쓰지 않는다. */
export function createSvgPainter({ width, height }: Size): SvgPainter {
  const shapes: string[] = [];
  let opacityAttribute = "";

  return {
    polygon(points, { fill, stroke, lineWidth = 1 }) {
      const strokeAttributes = stroke
        ? ` stroke="${escapeAttribute(stroke)}" stroke-width="${format(lineWidth)}"`
        : "";
      const fillAttribute = ` fill="${fill ? escapeAttribute(fill) : "none"}"`;
      shapes.push(
        `<path d="${toPath(points)}Z"${fillAttribute}${strokeAttributes}${opacityAttribute}/>`,
      );
    },
    polyline(points, color, lineWidth) {
      shapes.push(
        `<path d="${toPath(points)}" fill="none" stroke="${escapeAttribute(color)}" stroke-width="${format(lineWidth)}"${opacityAttribute}/>`,
      );
    },
    setOpacity(opacity) {
      opacityAttribute = opacity < 1 ? ` opacity="${format(opacity)}"` : "";
    },
    toSvg() {
      return (
        `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
        `<g stroke-linejoin="round" stroke-linecap="round">${shapes.join("")}</g></svg>`
      );
    },
  };
}
