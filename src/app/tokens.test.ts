import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { TOPICS } from "@/lib/category-meta";

const css = readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf8");

function readTokens(selector: string): Record<string, string> {
  const block = css.slice(css.indexOf(`\n${selector} {`));
  return Object.fromEntries(
    [...block.slice(0, block.indexOf("\n}")).matchAll(/--color-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map(
      ([, name, value]) => [name, value],
    ),
  );
}

const light = readTokens("@theme static");
const dark = { ...light, ...readTokens(".dark") };

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [bright, dim] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (bright + 0.05) / (dim + 0.05);
}

const AA = 4.5;

describe("색 토큰의 명암비", () => {
  it.each([
    ["밝은 테마", light],
    ["어두운 테마", dark],
  ])("%s 의 글자와 단추가 바탕 위에서 AA 를 지킨다", (_, token) => {
    const pairs: [string, string][] = [
      ["ink", "bg"],
      ["mut", "bg"],
      ["link", "bg"],
      ["red", "bg"],
      ["ink", "soft"],
      ["mut", "soft"],
      ["link", "soft"],
      ["on-field", "field"],
      ["on-field-mut", "field"],
      ["on-field-soft", "field"],
      // 단추에 마우스를 올리면 흰 바탕에 field 색 글자가 된다
      ["field", "on-field"],
      ["code-ink", "code"],
      // 첫 화면 그림의 이름표
      ["label-ink", "on-field"],
      ["label-mut", "on-field"],
    ];
    const failed = pairs.filter(([text, ground]) => contrast(token[text], token[ground]) < AA);
    expect(failed).toEqual([]);
  });

  it("모든 주제 색 위에서 흰 글자가 AA 를 지킨다", () => {
    const failed = Object.entries(TOPICS).filter(([, topic]) => contrast("#ffffff", topic.color) < AA);
    expect(failed).toEqual([]);
  });
});

describe("포커스 테두리의 명암비", () => {
  const RING = 3;

  it.each([
    ["밝은 테마", light],
    ["어두운 테마", dark],
  ])("%s 의 바탕과 옅은 면, 코드 위에서 3:1 이상이다", (_, token) => {
    const failed = ["bg", "soft", "code"].filter((ground) => contrast(token.focus, token[ground]) < RING);
    expect(failed).toEqual([]);
  });

  it("색 바탕 위의 amber 가 두 테마에서 3:1 이상이다", () => {
    expect(css).toMatch(/\.site-head:not\(\[data-stuck\]\) \{\s*--color-focus: var\(--color-amber\);/);
    expect(contrast(light.amber, light.field)).toBeGreaterThanOrEqual(RING);
    expect(contrast(dark.amber, dark.field)).toBeGreaterThanOrEqual(RING);
  });

  it("주제 색 위에서는 흰 테두리를 쓰고 모든 주제에서 3:1 이상이다", () => {
    expect(css).toMatch(
      /\[data-ground="topic"\]\) \.site-head:not\(\[data-stuck\]\) \{\s*--color-focus: var\(--color-on-field\);/,
    );
    const failed = Object.entries(TOPICS).filter(([, topic]) => contrast("#ffffff", topic.color) < RING);
    expect(failed).toEqual([]);
  });

  it("화면 위에 남은 머리는 밝은 바탕에 놓이므로 색 바탕용 포커스 색을 쓰지 않는다", () => {
    const rules = [...css.matchAll(/([^{}]*\.site-head[^{}]*)\{[^}]*--color-focus:/g)].map(([, selector]) => selector);
    expect(rules.length).toBeGreaterThan(0);
    expect(rules.filter((selector) => !selector.includes(".site-head:not([data-stuck])"))).toEqual([]);
  });

  it("포커스 테두리가 포커스 토큰을 쓴다", () => {
    expect(css).toMatch(/:focus-visible \{\s*outline: 3px solid var\(--color-focus\);/);
  });
});

describe("모양 토큰", () => {
  it("모서리 반지름은 모두 0 이다", () => {
    const values = [...css.matchAll(/--radius[a-z0-9-]*:\s*([^;]+);/g)].map(([, value]) => value);
    expect(values.length).toBeGreaterThan(0);
    expect(new Set(values)).toEqual(new Set(["0"]));
  });

  it("쓰는 화면이 모두 선언된 색 이름을 쓴다", () => {
    const declared = new Set([...css.matchAll(/--color-([a-z0-9-]+):/g)].map(([, name]) => name));
    const root = path.join(process.cwd(), "src");
    const used = readdirSync(root, { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(tsx?|css)$/.test(file) && !/\.test\.tsx?$/.test(file))
      .flatMap((file) =>
        [...readFileSync(path.join(root, file), "utf8").matchAll(/var\(--color-([a-z0-9-]+)/g)].map(
          ([, name]) => `${name} (${file})`,
        ),
      );
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter((use) => !declared.has(use.split(" ")[0]))).toEqual([]);
  });

  it("그라데이션과 번짐을 쓰지 않는다", () => {
    expect(css).not.toMatch(/gradient\(|blur\(/);
  });
});
