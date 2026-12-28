import { ImageResponse } from "next/og";
import { AMBER_LAMP } from "@/components/hall/drawing/colors";
import { boxExtent, IsometricPen, placeBox } from "@/components/hall/drawing/isometric";
import { createSvgPainter } from "@/components/hall/drawing/svg-painter";
import { OG_TOKENS } from "./share-image";

const RACK = { x0: 0, x1: 1, y0: 0, y1: 1, height: 1.15 };

/** 코발트 바탕에 놓인 랙 하나. 작은 크기에서도 읽히게 서랍 둘만 그린다. */
export function renderIcon(size: number): ImageResponse {
  const painter = createSvgPainter({ width: size, height: size });
  painter.polygon(
    [
      [0, 0],
      [size, 0],
      [size, size],
      [0, size],
    ],
    { fill: OG_TOKENS.field },
  );

  const extent = boxExtent(RACK);
  const scale = (size * 0.8) / Math.max(extent.width, extent.height);
  const pen = new IsometricPen(painter, placeBox(RACK, scale, [size / 2, size / 2]));
  pen.box(0, 0, 0, 1, 1, RACK.height, "ivory");
  pen.frontFace(0.14, 0.86, 1, 0.66, 0.92, AMBER_LAMP);
  pen.frontFace(0.14, 0.86, 1, 0.22, 0.48, "#262e38");

  const src = `data:image/svg+xml;base64,${Buffer.from(painter.toSvg()).toString("base64")}`;
  return new ImageResponse(<img src={src} alt="" width={size} height={size} />, { width: size, height: size });
}
