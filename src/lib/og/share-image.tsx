import { ImageResponse } from "next/og";
import { renderCoverSvg } from "@/components/hall/cover/cover-svg";
import type { CoverFrame, CoverSubject } from "@/components/hall/cover/draw-cover";
import type { Rect } from "@/components/hall/drawing/painter";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og";
import { SITE } from "@/lib/site";
import { loadOgFonts } from "./fonts";
import {
  dropEmoji,
  layoutShareText,
  OG_PADDING,
  textRects,
  TITLE_TRACKING,
} from "./text-layout";

/** satori 는 CSS 변수를 읽지 못한다. globals.css 의 밝은 테마 값과 같은지 테스트가 확인한다. */
export const OG_TOKENS = { field: "#1b45ae", onField: "#ffffff", onFieldMut: "#dbe5ff" } as const;

const FONT_FAMILY = { serif: "FOS Serif", sans: "FOS Sans" } as const;
const BRAND = { top: 44, size: 32, height: 42 } as const;
/** 사이트 이름 아래로 그림이 올라오지 않게 비우는 높이 */
const TOP_INSET = 92;

export interface Picture {
  src: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function coverPicture(subject: CoverSubject, frame: CoverFrame, left = 0, top = 0): Picture {
  const svg = renderCoverSvg(subject, frame);
  return {
    src: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    left,
    top,
    width: frame.width,
    height: frame.height,
  };
}

/** 바탕 전체에 그림 한 장을 그린다. 그림은 글이 놓인 자리를 피한다. */
export const fullCover = (subject: CoverSubject) => (keepClear: readonly Rect[]) => [
  coverPicture(subject, { width: OG_WIDTH, height: OG_HEIGHT, keepClear, topInset: TOP_INSET }),
];

interface ShareImageOptions {
  title: string;
  description?: string;
  meta?: readonly string[];
  background: string;
  /** 제목에 사이트 이름이 들어 있으면 끈다. */
  brand?: boolean;
  draw: (keepClear: readonly Rect[]) => Picture[];
}

/** 공유 이미지 한 장. 그리지 못하면 200 으로 깨진 그림을 보내지 않도록 다 그린 뒤에 돌려준다. */
export async function renderShareImage({
  title,
  description,
  meta,
  background,
  brand = true,
  draw,
}: ShareImageOptions): Promise<Response> {
  const lines = layoutShareText({ title: dropEmoji(title) || SITE.name, description, meta });
  const mutedInk = background === OG_TOKENS.field ? OG_TOKENS.onFieldMut : OG_TOKENS.onField;

  const image = new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", background }}>
        {draw(textRects(lines)).map(({ src, left, top, width, height }) => (
          <img key={`${left},${top}`} src={src} alt="" width={width} height={height} style={{ position: "absolute", left, top }} />
        ))}
        {brand && (
          <div
            style={{
              position: "absolute",
              left: OG_PADDING,
              top: BRAND.top,
              fontFamily: FONT_FAMILY.serif,
              fontSize: BRAND.size,
              lineHeight: `${BRAND.height}px`,
              letterSpacing: BRAND.size * TITLE_TRACKING,
              color: OG_TOKENS.onField,
            }}
          >
            {SITE.name}
          </div>
        )}
        {lines.map(({ text, font, size, height, top, left, role }) => (
          <div
            key={`${left},${top}`}
            style={{
              position: "absolute",
              left,
              top,
              fontFamily: FONT_FAMILY[font],
              fontSize: size,
              lineHeight: `${height}px`,
              letterSpacing: font === "serif" ? size * TITLE_TRACKING : 0,
              whiteSpace: "nowrap",
              color: role === "description" ? mutedInk : OG_TOKENS.onField,
            }}
          >
            {text}
          </div>
        ))}
      </div>
    ),
    { width: OG_WIDTH, height: OG_HEIGHT, fonts: await loadOgFonts() },
  );
  return new Response(await image.arrayBuffer(), { headers: image.headers });
}
