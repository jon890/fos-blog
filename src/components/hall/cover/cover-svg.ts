import { createSvgPainter } from "../drawing/svg-painter";
import { drawCover, type CoverFrame, type CoverSubject } from "./draw-cover";

/** 글 그림을 SVG 문자열로 만든다. DOM 이 없는 서버에서 공유 이미지를 그릴 때 쓴다. */
export function renderCoverSvg(subject: CoverSubject, frame: CoverFrame): string {
  const painter = createSvgPainter(frame);
  drawCover(painter, subject, frame);
  return painter.toSvg();
}
