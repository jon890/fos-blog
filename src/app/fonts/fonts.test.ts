import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PRELOAD_FONTS } from "./preload";

const root = process.cwd();
const fontsCss = readFileSync(path.join(root, "src/app/fonts/fonts.css"), "utf8");
const globalsCss = readFileSync(path.join(root, "src/app/globals.css"), "utf8");

interface Face {
  family: string;
  weight: string;
  url: string;
  ranges: [number, number][];
}

const faces: Face[] = [...fontsCss.matchAll(/@font-face\{([^}]*)\}/g)]
  .map(([, body]) => body)
  .filter((body) => body.includes("url("))
  .map((body) => ({
    family: /font-family:"([^"]+)"/.exec(body)![1],
    weight: /font-weight:([^;]+)/.exec(body)![1],
    url: /url\("([^"]+)"\)/.exec(body)![1],
    ranges: /unicode-range:([^;]+)/
      .exec(body)![1]
      .split(",")
      .map((range) => {
        const [from, to = from] = range
          .replace("U+", "")
          .split("-")
          .map((hex) => parseInt(hex, 16));
        return [from, to];
      }),
  }));

const has = (face: Face, char: string) =>
  face.ranges.some(([from, to]) => from <= char.codePointAt(0)! && char.codePointAt(0)! <= to);

describe("화면 글꼴", () => {
  it("글꼴 변수가 자기 자신을 가리키지 않는다(가리키면 지정한 글꼴이 하나도 적용되지 않는다)", () => {
    const loops = [...globalsCss.matchAll(/(--font-[a-z-]+):\s*var\((--font-[a-z-]+)\)/g)].filter(
      ([, name, target]) => name === target,
    );
    expect(loops).toEqual([]);
  });

  it.each(["serif", "sans", "mono"])("--font-%s 의 첫 글꼴이 실제로 받는 글꼴이다", (name) => {
    const first = new RegExp(`--font-${name}: "([^"]+)"`).exec(globalsCss)?.[1];
    expect(faces.map((face) => face.family)).toContain(first);
  });

  it("CSS 가 가리키는 글꼴 파일이 모두 있고, 가리키지 않는 파일은 남아 있지 않다", () => {
    const files = readdirSync(path.join(root, "public/fonts/web")).filter((file) => file.endsWith(".woff2"));
    expect(faces.map((face) => path.basename(face.url)).sort()).toEqual(files.sort());
  });

  it("같은 글꼴과 굵기 안에서 한 글자는 한 조각에만 있다(겹치면 같은 글자를 두 번 받는다)", () => {
    const groups = Map.groupBy(faces, (face) => `${face.family} ${face.weight}`);
    for (const group of groups.values()) {
      const ranges = group.flatMap((face) => face.ranges).sort((a, b) => a[0] - b[0]);
      ranges.slice(1).forEach(([from], index) => expect(from).toBeGreaterThan(ranges[index][1]));
    }
  });

  it("제목과 본문 글꼴은 KS X 1001 의 한글을 모두 담는다", () => {
    for (const [family, weight] of [
      ["FOS Serif", "600 800"],
      ["FOS Sans", "400"],
      ["FOS Sans", "600"],
    ]) {
      const group = faces.filter((face) => face.family === family && face.weight === weight);
      const missing = [..."가힝왜끝까뷁"].filter((char) => !group.some((face) => has(face, char)));
      // "뷁" 은 KS X 1001 밖이라 대체 글꼴로 보인다
      expect(missing).toEqual(["뷁"]);
    }
  });

  it("미리 받는 조각은 제목과 본문의 첫 조각이고, 화면에 늘 보이는 글자를 담는다", () => {
    const wanted = PRELOAD_FONTS.map((url) => faces.find((face) => face.url === url)!);
    expect(wanted.map((face) => face.family).sort()).toEqual(["FOS Sans", "FOS Serif"]);
    const sans = wanted.find((face) => face.family === "FOS Sans")!;
    expect([..."글시리즈찾기주제소개연락처용어사전"].filter((char) => !has(sans, char))).toEqual([]);
    for (const url of PRELOAD_FONTS) expect(existsSync(path.join(root, "public", url))).toBe(true);
  });

  it("글꼴 라이선스를 파일 옆에 둔다", () => {
    const licenses = readdirSync(path.join(root, "public/fonts/web")).filter((file) => file.startsWith("OFL-"));
    expect(licenses.sort()).toEqual(["OFL-IBMPlexMono.txt", "OFL-IBMPlexSansKR.txt", "OFL-NotoSerifKR.txt"]);
  });
});
