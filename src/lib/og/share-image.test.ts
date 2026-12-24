import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TOPICS } from "@/lib/category-meta";
import { loadOgFonts } from "./fonts";
import { fullCover, OG_TOKENS } from "./share-image";

describe("공유 이미지의 색", () => {
  it("globals.css 의 밝은 테마 토큰과 같다", () => {
    const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");
    const valueOf = (name: string) => css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-f]{6});`))?.[1];
    expect(OG_TOKENS).toEqual({
      field: valueOf("field"),
      onField: valueOf("on-field"),
      onFieldMut: valueOf("on-field-mut"),
    });
  });
});

describe("공유 이미지의 글꼴", () => {
  it("요청마다 다시 해석하지 않도록 같은 배열을 돌려준다", async () => {
    expect(await loadOgFonts()).toBe(await loadOgFonts());
  });
});

describe("공유 이미지의 그림", () => {
  const draw = (postPath: string) =>
    fullCover({
      title: "글",
      path: postPath,
      background: TOPICS.database.color,
      topicScene: TOPICS.database.scene,
    })([])[0].src;

  it("같은 글은 같은 그림이고 다른 글은 다른 그림이다", () => {
    expect(draw("database/a.md")).toBe(draw("database/a.md"));
    expect(draw("database/a.md")).not.toBe(draw("database/b.md"));
  });
});
