// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ArticleFooter } from "./ArticleFooter";

afterEach(cleanup);

const hrefOf = (name: string | RegExp) => screen.getByRole("link", { name }).getAttribute("href");

describe("본문 끝", () => {
  it("글이 들어 있는 모든 폴더와 태그로 가는 링크를 보인다", () => {
    render(<ArticleFooter categories={["database", "AI/RAG", "network"]} tags={["c#"]} />);

    expect(hrefOf("데이터베이스")).toBe("/category/database");
    expect(hrefOf("AI/RAG")).toBe("/category/ai/rag");
    expect(hrefOf("network")).toBe("/category/network");
    expect(hrefOf("#c#")).toBe("/tag/c%23");
  });

  it("태그 링크는 표기와 관계없이 소문자 주소로 잇고, 대소문자만 다른 태그는 하나만 보인다", () => {
    render(<ArticleFooter categories={["java"]} tags={["Spring", "spring"]} />);

    expect(screen.getAllByRole("link", { name: /spring/i }).map((link) => link.getAttribute("href"))).toEqual([
      "/tag/spring",
    ]);
  });

  it("시리즈의 이전 글과 다음 글로 잇는다", () => {
    render(
      <ArticleFooter
        categories={["java"]}
        prevInSeries={{ title: "앞", slug: "java/a b.md" }}
        nextInSeries={{ title: "뒤", slug: "java/c.md" }}
      />,
    );

    expect(hrefOf(/이전 글.*앞/)).toBe("/posts/java/a%20b.md");
    expect(hrefOf(/다음 글.*뒤/)).toBe("/posts/java/c.md");
  });

  it("시리즈의 앞뒤 글과 태그가 없으면 그 자리를 비우지 않고 없앤다", () => {
    render(<ArticleFooter categories={["java"]} />);

    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByText("태그")).toBeNull();
  });
});
