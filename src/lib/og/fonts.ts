import fs from "node:fs/promises";
import path from "node:path";

const FONT_FILES = [
  { name: "FOS Serif", weight: 700, file: "fos-serif-700.woff" },
  { name: "FOS Sans", weight: 500, file: "fos-sans-500.woff" },
] as const;

async function readFonts() {
  return Promise.all(
    FONT_FILES.map(async ({ name, weight, file }) => ({
      name,
      weight,
      style: "normal" as const,
      data: await fs.readFile(path.join(process.cwd(), "public/fonts/og", file)),
    })),
  );
}

let fonts: ReturnType<typeof readFonts> | null = null;

/**
 * 공유 이미지의 제목(명조 700)과 본문(고딕 500) 글꼴.
 * next/og 는 해석한 글꼴을 배열마다 보관하므로 언제나 같은 배열을 돌려준다. 새 배열을 넘기면 요청마다 다시 해석한다.
 */
export function loadOgFonts() {
  fonts ??= readFonts().catch((error) => {
    fonts = null;
    throw error;
  });
  return fonts;
}
