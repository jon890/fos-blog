// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ArticleJsonLd, BreadcrumbJsonLd, WebsiteJsonLd } from "./JsonLd";

const TITLE = "</script><b>태그</b> 와 <!--<script> 다루기";
const URL = "https://blog.fosworld.co.kr/posts/AI/a.md";

/** 서버가 보낸 HTML 을 브라우저처럼 해석해 구조화 데이터를 읽는다. */
function parseJsonLd(element: React.ReactElement) {
  const container = document.createElement("div");
  container.innerHTML = renderToStaticMarkup(element);
  expect(container.childNodes).toHaveLength(1);
  return JSON.parse(container.querySelector("script")!.textContent!);
}

describe("JsonLd", () => {
  it("제목에 script 태그가 있어도 구조화 데이터가 중간에 끊기지 않는다", () => {
    expect(
      parseJsonLd(
        <ArticleJsonLd url={URL} title={TITLE} description={TITLE} authorName="jon890" imageUrl={URL} />,
      ),
    ).toMatchObject({ headline: TITLE, description: TITLE });
    expect(
      parseJsonLd(<BreadcrumbJsonLd items={[{ name: TITLE, url: URL }]} />).itemListElement[0].name,
    ).toBe(TITLE);
    expect(parseJsonLd(<WebsiteJsonLd url={URL} name={TITLE} description="" />).name).toBe(TITLE);
  });
});
