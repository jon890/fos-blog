import { createCanvasPainter } from "../drawing/canvas-painter";
import type { Rect, Size, Surface } from "../drawing/painter";

/** 화소가 촘촘한 화면에서도 두 배까지만 그려 계산량을 묶어 둔다. */
const MAX_PIXEL_RATIO = 2;

/** 캔버스를 그리기 판으로 감싼다. 좌표는 화소 비율과 상관없이 CSS 픽셀로 쓴다. */
export function createCanvasSurface(canvas: HTMLCanvasElement): Surface | null {
  const context = canvas.getContext("2d");
  if (!context) return null;
  return {
    painter: createCanvasPainter(context),
    resize({ width, height }: Size) {
      const ratio = Math.min(MAX_PIXEL_RATIO, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
    },
    clear: () => context.clearRect(0, 0, canvas.width, canvas.height),
  };
}

/** 내용이 바뀌는 칸에 붙인다. 지금 글이 짧아도 칸 전체를 비워 둔다. */
const KEEP_CLEAR_SELECTOR = "[data-hall-keep-clear]";

/** 글이 놓인 자리를 frame 의 왼쪽 위를 기준으로 잰다. 제목은 줄마다 실제 폭만 잡는다. */
export function measureText(root: Element, frame: Element): Rect[] {
  const origin = frame.getBoundingClientRect();
  const boxes: DOMRect[] = Array.from(root.querySelectorAll(KEEP_CLEAR_SELECTOR), (element) =>
    element.getBoundingClientRect(),
  );
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const { currentNode } = walker;
    if (!currentNode.textContent?.trim() || currentNode.parentElement?.closest(KEEP_CLEAR_SELECTOR)) continue;
    range.selectNodeContents(currentNode);
    boxes.push(...range.getClientRects());
  }
  return boxes
    .filter(({ width, height }) => width > 0 && height > 0)
    .map(({ left, top, right, bottom }) => ({
      left: left - origin.left,
      top: top - origin.top,
      right: right - origin.left,
      bottom: bottom - origin.top,
    }));
}
