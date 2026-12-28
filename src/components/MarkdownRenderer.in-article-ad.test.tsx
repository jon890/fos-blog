import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { InArticleAd } from "./InArticleAd";
import { MarkdownRenderer } from "./MarkdownRenderer";

const AD = <InArticleAd clientId="ca-pub-fixture" />;
const PARAGRAPH = "가".repeat(1500);
const LONG = `도입\n\n## 하나\n\n${PARAGRAPH}\n\n## 둘\n\n${PARAGRAPH}`;

const renderArticle = async (content: string, middleSlot?: ReactNode) =>
  renderToStaticMarkup(await MarkdownRenderer({ content, basePath: "a.md", middleSlot }));

describe("본문 안의 광고 자리", () => {
  it("서버가 만든 HTML 에 광고 표시와 자리가 소제목 바로 앞에 하나만 들어간다", async () => {
    const html = await renderArticle(LONG, AD);

    expect(html.match(/<ins /g)).toHaveLength(1);
    expect(html).toMatch(
      /<\/p>\s*<div class="in-article-ad"><p class="in-article-ad-label">광고<\/p><ins [^>]*><\/ins><\/div><h2 id="둘">/,
    );
    for (const attribute of [
      'class="adsbygoogle"',
      'style="display:block;text-align:center"',
      'data-ad-layout="in-article"',
      'data-ad-format="fluid"',
      'data-ad-client="ca-pub-fixture"',
      'data-ad-slot="3995801194"',
    ]) {
      expect(html).toContain(attribute);
    }
  });

  it("광고 자리를 빼면 광고가 없는 본문과 HTML 이 같다", async () => {
    const html = await renderArticle(LONG, AD);

    expect(html.replace(renderToStaticMarkup(AD), "")).toBe(await renderArticle(LONG));
  });

  it("짧은 글에는 광고 자리를 넣지 않는다", async () => {
    expect(await renderArticle("## 하나\n\n짧다\n\n## 둘\n\n짧다", AD)).not.toContain("adsbygoogle");
  });
});
