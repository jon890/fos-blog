import type { Rect } from "@/components/hall/drawing/painter";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og";
import FONT_WIDTHS from "./font-widths.json";

export const OG_PADDING = 64;

type FontName = keyof typeof FONT_WIDTHS;

/** 제목의 자간(em). globals.css 의 제목과 같다. */
export const TITLE_TRACKING = -0.022;

const FULL_WIDTH = OG_WIDTH - OG_PADDING * 2;
/** 그림을 옆에 둘 때 글이 쓰는 폭. 글 화면의 머리처럼 왼쪽 56% 다. */
const SIDE_WIDTH = Math.floor(FULL_WIDTH * 0.56);

/** 앞에서부터 처음 들어맞는 크기를 쓴다. 옆에 그림을 둘 폭으로 세 줄이 넘으면 전체 폭을 쓰고 그림은 위에 놓인다. */
const TITLE_STEPS = [
  { size: 68, width: SIDE_WIDTH, maxLines: 3 },
  { size: 60, width: SIDE_WIDTH, maxLines: 3 },
  { size: 54, width: SIDE_WIDTH, maxLines: 3 },
  { size: 48, width: SIDE_WIDTH, maxLines: 3 },
  { size: 54, width: FULL_WIDTH, maxLines: 3 },
  { size: 46, width: FULL_WIDTH, maxLines: 3 },
  { size: 38, width: FULL_WIDTH, maxLines: 3 },
  // 제목은 500자까지 저장된다. 아주 길면 줄 수를 늘려서라도 끝까지 보인다.
  { size: 32, width: FULL_WIDTH, maxLines: 6 },
  { size: 24, width: FULL_WIDTH, maxLines: Infinity },
] as const;

function charWidth(char: string, font: FontName): number {
  const { hangul, chars } = FONT_WIDTHS[font];
  if (char >= "가" && char <= "힣") return hangul;
  // 글꼴에 없는 글자는 한자처럼 한 칸을 다 쓴다고 본다.
  return (chars as Record<string, number>)[char] ?? 1;
}

export function measureText(text: string, font: FontName, size: number): number {
  const tracking = font === "serif" ? TITLE_TRACKING : 0;
  let width = 0;
  for (const char of text) width += charWidth(char, font) + tracking;
  return width * size;
}

/** 낱말 사이에서만 줄을 나눈다. 한 줄보다 긴 낱말만 글자 단위로 나눈다. */
export function wrapText(text: string, font: FontName, size: number, maxWidth: number): string[] {
  const fits = (line: string) => measureText(line, font, size) <= maxWidth;
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = line ? `${line} ${word}` : word;
    if (fits(joined)) {
      line = joined;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    for (const char of word) {
      if (line && !fits(line + char)) {
        lines.push(line);
        line = "";
      }
      line += char;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** 줄 수를 늘리지 않는 가장 좁은 폭으로 나눠, 마지막 줄에 한 낱말만 남지 않게 한다. */
function wrapEvenly(text: string, font: FontName, size: number, maxWidth: number): string[] {
  let best = wrapText(text, font, size, maxWidth);
  for (let width = maxWidth * 0.96; width > maxWidth * 0.5; width *= 0.96) {
    const lines = wrapText(text, font, size, width);
    if (lines.length > best.length) break;
    best = lines;
  }
  return best;
}

/**
 * 글꼴에 없는 이모지를 뺀다. next/og 는 이모지를 외부 CDN 에서 받아 오는데,
 * 받지 못하면 그림 전체를 만들지 못한다.
 */
export function dropEmoji(text: string): string {
  return text
    .replace(/\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|\u200d|\ufe0f|\u20e3/gu, (char) =>
      char in FONT_WIDTHS.serif.chars ? char : "",
    )
    .replace(/\s+/g, " ")
    .trim();
}

export interface TextLine {
  text: string;
  font: FontName;
  size: number;
  height: number;
  top: number;
  left: number;
  role: "title" | "description" | "meta";
}

interface ShareText {
  title: string;
  description?: string;
  /** 주제, 날짜, 글 수처럼 한 줄에 나란히 놓는 짧은 정보 */
  meta?: readonly string[];
}

const DESCRIPTION = { size: 27, height: 42, gap: 20 } as const;
const META = { size: 26, height: 36, gap: 24, between: 22 } as const;

/** 글을 왼쪽 아래에 맞춰 쌓고 줄마다 놓일 자리를 정한다. */
export function layoutShareText({ title, description = "", meta = [] }: ShareText): TextLine[] {
  const lines: TextLine[] = [];
  let bottom = OG_HEIGHT - OG_PADDING;
  const stack = (texts: readonly string[], line: Pick<TextLine, "font" | "size" | "height" | "role">) => {
    const top = bottom - texts.length * line.height;
    texts.forEach((text, index) =>
      lines.push({ ...line, text, left: OG_PADDING, top: top + index * line.height }),
    );
    bottom = top;
  };

  if (meta.length > 0) {
    bottom -= META.height;
    let left = OG_PADDING;
    for (const text of meta) {
      lines.push({ text, font: "sans", size: META.size, height: META.height, top: bottom, left, role: "meta" });
      left += measureText(text, "sans", META.size) + META.between;
    }
    bottom -= META.gap;
  }
  if (description) {
    const { size, height, gap } = DESCRIPTION;
    stack(wrapEvenly(description, "sans", size, SIDE_WIDTH), { font: "sans", size, height, role: "description" });
    bottom -= gap;
  }

  for (const { size, width, maxLines } of TITLE_STEPS) {
    const texts = wrapEvenly(title, "serif", size, width);
    if (texts.length > maxLines) continue;
    stack(texts, { font: "serif", size, height: Math.round(size * 1.3), role: "title" });
    break;
  }
  return lines;
}

/** 그림이 피해야 하는 자리 */
export function textRects(lines: readonly TextLine[]): Rect[] {
  return lines.map(({ text, font, size, height, top, left }) => ({
    left,
    top,
    right: left + measureText(text, font, size),
    bottom: top + height,
  }));
}
