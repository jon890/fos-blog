import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

import { MarkdownRenderer } from "./MarkdownRenderer";

describe("좁은 화면에서 본문이 화면을 밀지 않게 하는 규칙", () => {
  const css = readFileSync(join(__dirname, "markdown/markdown.css"), "utf-8");
  const globals = readFileSync(join(__dirname, "../app/globals.css"), "utf-8");

  /** 선택자가 정확히 같은 규칙의 내용 */
  function rule(selector: string): string {
    const start = css.indexOf(`\n${selector} {`);
    return start === -1 ? "" : css.slice(start, css.indexOf("}", start));
  }

  it("낱말 가운데에서 줄을 바꾸지 않되, 화면보다 긴 식별자는 줄을 바꾼다 (#136)", () => {
    expect(globals).toMatch(/word-break:\s*keep-all/);
    expect(rule(".markdown")).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it("긴 코드는 코드 블록 안에서 옆으로 움직인다 (#138)", () => {
    expect(rule(".markdown pre")).toMatch(/overflow-x:\s*auto/);
  });

  it("넓은 표는 칸이 뭉개지지 않는 폭을 지키고 표 안에서 옆으로 움직인다 (#137)", async () => {
    const html = renderToStaticMarkup(
      await MarkdownRenderer({ content: "| 표 |\n|---|\n| 칸 |", basePath: "" }),
    );

    expect(html).toMatch(/<div class="table-scroll"[^>]*><table>/);
    expect(rule(".markdown .table-scroll")).toMatch(/overflow-x:\s*auto/);
    expect(rule(".markdown table")).toMatch(/min-width:\s*32rem/);
  });
});
