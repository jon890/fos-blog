import { describe, it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

import { MarkdownRenderer } from "./MarkdownRenderer";

/**
 * 감싸는 class 와 CSS 의 선택자가 어긋나면 본문의 모양이 오류 없이 통째로 사라진다.
 * 모바일에서만 class 가 빠져 코드 블록이 흰 바탕에 검은 글자로 보인 적이 있다.
 */
describe("MarkdownRenderer 를 감싸는 class", () => {
  it("화면 폭에 상관없이 markdown.css 가 꾸미는 class 로 본문을 감싼다", async () => {
    const html = renderToStaticMarkup(await MarkdownRenderer({ content: "본문", basePath: "" }));
    const css = readFileSync(join(__dirname, "markdown/markdown.css"), "utf-8");

    expect(html).toMatch(/^<div class="markdown">/);
    expect(css).toMatch(/^\.markdown \.code-card \{/m);
  });
});
