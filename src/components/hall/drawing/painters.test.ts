import { describe, expect, it } from "vitest";
import { drawCover, type CoverSubject } from "../cover/draw-cover";
import { COVER_SCENES, type CoverSceneName } from "../cover/scenes";
import { createCanvasPainter, type CanvasContext } from "./canvas-painter";
import { createSvgPainter } from "./svg-painter";

interface Shape {
  path: string;
  fill: string;
  stroke: string;
  lineWidth: string;
}

const round = (value: number) => String(Math.round(value * 100) / 100);

/** 캔버스에 들어온 호출을 SVG 와 견줄 수 있는 모양 목록으로 바꾼다. */
function createFakeContext() {
  const shapes: Shape[] = [];
  let path = "";
  let current: Shape | null = null;
  const shape = () => {
    if (!current) {
      current = { path, fill: "none", stroke: "", lineWidth: "" };
      shapes.push(current);
    }
    return current;
  };
  const context: CanvasContext = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 1,
    lineJoin: "miter",
    lineCap: "butt",
    globalAlpha: 1,
    beginPath: () => {
      path = "";
      current = null;
    },
    moveTo: (x, y) => void (path += `M${round(x)} ${round(y)}`),
    lineTo: (x, y) => void (path += `L${round(x)} ${round(y)}`),
    closePath: () => void (path += "Z"),
    fill: () => void (shape().fill = String(context.fillStyle)),
    stroke: () => {
      shape().stroke = String(context.strokeStyle);
      shape().lineWidth = round(context.lineWidth);
    },
  };
  return { context, shapes };
}

function readSvgShapes(svg: string): Shape[] {
  return Array.from(svg.matchAll(/<path ([^>]*)\/>/g), ([, attributes]) => {
    const read = (name: string) => attributes.match(new RegExp(`(?:^| )${name}="([^"]*)"`))?.[1] ?? "";
    return { path: read("d"), fill: read("fill"), stroke: read("stroke"), lineWidth: read("stroke-width") };
  });
}

describe("두 가지 그리기 방식", () => {
  it.each(Object.keys(COVER_SCENES) as CoverSceneName[])(
    "%s 장면을 캔버스와 SVG 로 그리면 모양, 색, 굵기, 순서가 같다",
    (topicScene) => {
      const subject: CoverSubject = { title: "제목", path: "java/a.md", background: "#1c47b0", topicScene };
      const frame = { width: 1200, height: 630 };
      const { context, shapes } = createFakeContext();
      drawCover(createCanvasPainter(context), subject, frame);
      const svg = createSvgPainter(frame);
      drawCover(svg, subject, frame);

      expect(shapes.length).toBeGreaterThan(50);
      expect(readSvgShapes(svg.toSvg())).toEqual(shapes);
    },
  );

  it("SVG 에 넣는 색의 특수 문자는 속성을 벗어나지 못한다", () => {
    const svg = createSvgPainter({ width: 10, height: 10 });
    svg.polygon(
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      { fill: '"/><script>' },
    );
    expect(svg.toSvg()).not.toContain("<script>");
  });
});
