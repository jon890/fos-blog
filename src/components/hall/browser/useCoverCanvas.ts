import { useEffect, type RefObject } from "react";
import type { CoverSubject } from "../cover/draw-cover";
import { createCanvasSurface, measureText } from "./canvas";
import { enqueueDraw } from "./draw-queue";

/** 이만큼 가까워지면 그리기 시작해, 화면에 들어올 때는 이미 그려져 있게 한다. */
const NEAR_MARGIN = "500px";

interface CoverCanvasOptions extends CoverSubject {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  /** 그림이 피할 글. 없으면 가운데에 그린다. */
  textRef?: RefObject<HTMLElement | null>;
  topInset?: number;
}

/** 캔버스가 화면에 가까워지면 그리기 코드를 내려받아 한 번 그리고, 크기가 바뀌면 다시 그린다. */
export function useCoverCanvas({
  canvasRef,
  textRef,
  topInset,
  title,
  path,
  background,
  topicScene,
}: CoverCanvasOptions) {
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let cancelDraw = () => {};
    let resizeObserver: ResizeObserver | null = null;

    const start = async () => {
      const { drawCover } = await import("../cover/draw-cover");
      if (disposed) return;
      const surface = createCanvasSurface(canvas);
      if (!surface) return;

      const draw = () => {
        const size = { width: canvas.clientWidth, height: canvas.clientHeight };
        if (size.width === 0 || size.height === 0) return;
        const text = textRef?.current;
        const keepClear = text ? measureText(text, canvas) : undefined;
        surface.resize(size);
        drawCover(surface.painter, { title, path, background, topicScene }, { ...size, keepClear, topInset });
      };
      const redraw = () => {
        cancelDraw();
        cancelDraw = enqueueDraw(draw);
      };
      // 관찰을 시작하면 바로 한 번 불리므로 첫 그림도 여기서 그린다.
      resizeObserver = new ResizeObserver(redraw);
      resizeObserver.observe(canvas);
      if (!textRef?.current) return;
      resizeObserver.observe(textRef.current);
      // 글꼴이 늦게 도착하면 칸의 크기는 같아도 줄이 바뀔 수 있다.
      if (document.fonts.status !== "loaded") {
        await document.fonts.ready;
        if (!disposed) redraw();
      }
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        intersectionObserver.disconnect();
        start().catch((error: unknown) => {
          // 그림은 꾸밈이다. 내려받지 못하면 바탕색만 남긴다.
          console.error("글 그림을 그리지 못했습니다", error);
        });
      },
      { rootMargin: NEAR_MARGIN },
    );
    intersectionObserver.observe(canvas);

    return () => {
      disposed = true;
      intersectionObserver.disconnect();
      resizeObserver?.disconnect();
      cancelDraw();
    };
  }, [canvasRef, textRef, topInset, title, path, background, topicScene]);
}
