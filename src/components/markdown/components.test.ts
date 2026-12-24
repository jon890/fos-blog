import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Element } from "hast";
import type { ReactElement } from "react";
import { createMarkdownComponents } from "./components";
import { parseMarkdownToHast } from "./unified-pipeline";

/** 코드 블록이 CodeCard 나 Mermaid 에 넘기는 props 를 꺼낸다. */
async function figurePropsOf(markdown: string) {
  const tree = await parseMarkdownToHast(markdown);
  const figure = createMarkdownComponents("").figure as (props: {
    node: Element;
  }) => ReactElement<{ rawCode?: string; chart?: string }>;
  return figure({ node: tree.children[0] as Element }).props;
}

describe("코드 블록 복사", () => {
  it("줄 사이에 빈 줄을 더하지 않고 들여쓰기와 빈 줄을 원문대로 복사한다", async () => {
    const code = "    return a;\n\n}\n  // 끝";
    expect((await figurePropsOf("```ts\n" + code + "\n```")).rawCode).toBe(code);
  });

  it("mermaid 원문의 줄 구성을 그대로 전달한다", async () => {
    const chart = "flowchart LR\n  A --> B\n  B --> C";
    expect((await figurePropsOf("```mermaid\n" + chart + "\n```")).chart).toBe(chart);
  });
});
