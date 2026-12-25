import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("server-only", () => ({}));

import { MarkdownRenderer } from "../MarkdownRenderer";

const block = (info: string, code = "code") => `\`\`\`${info}\n${code}\n\`\`\``;

async function render(...blocks: string[]) {
  const html = renderToStaticMarkup(
    await MarkdownRenderer({ content: blocks.join("\n\n"), basePath: "java/post.md" }),
  );
  return {
    html,
    groups: html.split('role="tablist"').slice(1).map((group) =>
      [...group.matchAll(/role="tab"[^>]*>([^<]*)</g)].map(([, name]) => name),
    ),
  };
}

describe("언어 탭으로 묶기", () => {
  it("탭 이름을 적은 이웃 코드 블록만 하나의 탭으로 묶는다", async () => {
    const { html, groups } = await render(
      block('python tab="Python"', "print(1)"),
      block('java tab="Java"', "var a = 1;"),
    );

    expect(groups).toEqual([["Python", "Java"]]);
    expect(html.match(/<figure class="code-card/g)).toHaveLength(2);
    expect(html).toContain("--shiki-dark");
  });

  it("탭 이름이 없는 이웃 코드 블록은 묶지 않고 그대로 둔다", async () => {
    const { html, groups } = await render(block("python"), block("java"));

    expect(groups).toEqual([]);
    expect(html.match(/<figure class="code-card/g)).toHaveLength(2);
  });

  it("탭 이름이 없는 코드 블록이 사이에 끼면 그 앞뒤를 하나로 묶지 않는다", async () => {
    const { groups } = await render(
      block('python tab="Python"'),
      block("bash"),
      block('java tab="Java"'),
    );

    expect(groups).toEqual([]);
  });

  it("묶음 뒤에 이름 없는 코드 블록이 이어져도 묶음에 넣지 않는다", async () => {
    const { html, groups } = await render(
      block('python tab="Python"'),
      block('java tab="Java"'),
      block("bash", "echo outside"),
    );

    expect(groups).toEqual([["Python", "Java"]]);
    expect(html.match(/role="tabpanel"/g)).toHaveLength(2);
    expect(html.slice(html.lastIndexOf('role="tabpanel"'))).toContain("outside");
  });

  it("탭 이름을 적은 코드가 하나뿐이면 탭을 만들지 않는다", async () => {
    expect((await render(block('python tab="Python"'), "문단")).groups).toEqual([]);
  });

  it("같은 이름이 다시 나오면 새 묶음을 시작한다", async () => {
    const { groups } = await render(
      block('python tab="Python"'),
      block('java tab="Java"'),
      block('python tab="Python"'),
      block('java tab="Java"'),
    );

    expect(groups).toEqual([
      ["Python", "Java"],
      ["Python", "Java"],
    ]);
  });

  it("목록이나 접는 글 안에 있는 코드 블록도 묶는다", async () => {
    const { groups } = await render(
      `<details>\n<summary>예시</summary>\n\n${block('python tab="Python"')}\n\n${block('java tab="Java"')}\n\n</details>`,
    );

    expect(groups).toEqual([["Python", "Java"]]);
  });

  it("탭 이름과 함께 적은 파일 이름과 강조 줄을 지킨다", async () => {
    const { html, groups } = await render(
      block('cpp tab="C/C++/CUDA" title="a.cc" {1}', "int a = 1;"),
      block('java tab="Java"'),
    );

    expect(groups).toEqual([["C/C++/CUDA", "Java"]]);
    expect(html).toContain('<span class="filename">a.cc</span>');
    expect(html.match(/data-highlighted-line=""/g)).toHaveLength(1);
    expect(html).not.toContain("data-highlighted-chars");
  });

  it("다이어그램에 탭 이름을 적어도 탭으로 묶지 않는다", async () => {
    const { groups } = await render(
      block('mermaid tab="그림"', "graph TD; A-->B;"),
      block('java tab="Java"'),
    );

    expect(groups).toEqual([]);
  });

  it("본문에 직접 쓴 HTML 로는 탭 묶음을 만들 수 없다", async () => {
    const { html, groups } = await render('<div data-code-tabs="true"><p>글</p></div>');

    expect(groups).toEqual([]);
    expect(html).not.toContain("data-code-tabs");
  });
});
