import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

import { MarkdownRenderer } from "./MarkdownRenderer";

async function renderMarkdown(content: string, basePath = "java/spring/post.md") {
  return renderToStaticMarkup(await MarkdownRenderer({ content, basePath }));
}

describe("MarkdownRenderer 컴포넌트 매핑", () => {
  it("이미지 확대를 감싸지 않은 카테고리 README에서도 이미지를 그린다", async () => {
    const html = await renderMarkdown(
      "![구성도](https://raw.githubusercontent.com/o/r/main/a.png)",
    );

    expect(html).toContain('alt="구성도"');
    expect(html).not.toContain('role="button"');
  });
});
