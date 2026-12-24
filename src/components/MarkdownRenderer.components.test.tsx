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

  it("코드 블록에 적은 파일명, 줄 번호, 강조 줄을 표시한다", async () => {
    const html = await renderMarkdown(
      '```ts title="src/a.ts" showLineNumbers{5} {2}\nconst a = 1;\nconst b = 2;\n```',
    );

    expect(html.match(/src\/a\.ts/g)).toHaveLength(1);
    expect(html).toContain('<span class="filename">src/a.ts</span>');
    expect(html).toMatch(/<code[^>]* data-line-numbers=""/);
    expect(html).toMatch(/<code[^>]* style="counter-set:\s?line 4[;"]/);
    expect(html.match(/data-highlighted-line=""/g)).toHaveLength(1);
  });

  it("코드 블록의 설명은 파일명으로 쓰지 않고 그대로 보여준다", async () => {
    const html = await renderMarkdown('```ts caption="설정 예시"\nconst a = 1;\n```');

    expect(html).not.toContain('class="filename"');
    expect(html).toContain("설정 예시</figcaption>");
  });

  it("파일명에 든 용어를 도움말로 바꾸지 않아 본문의 첫 등장에 표시한다", async () => {
    const html = renderToStaticMarkup(
      await MarkdownRenderer({
        content: '```ts title="Redis 설정"\nconst a = 1;\n```\n\nRedis 를 쓴다.',
        basePath: "db/redis.md",
        glossaryTerms: [
          {
            id: "redis",
            term: "Redis",
            fullName: null,
            aliases: [],
            summary: "저장소",
            caseSensitive: false,
          },
        ],
      }),
    );

    expect(html).toContain('<span class="filename">Redis 설정</span>');
    expect(html).toContain('title="Redis: 저장소"');
  });

  it("이름이 http로 시작하는 상대 경로 글도 블로그 글로 연결한다", async () => {
    const html = await renderMarkdown("[캐시](http-cache.md#etag)");

    expect(html).toContain('href="/posts/java/spring/http-cache.md#etag"');
    expect(html).not.toContain('target="_blank"');
  });

  it(".md 로 끝나는 메일 주소를 글 경로로 바꾸지 않는다", async () => {
    expect(await renderMarkdown("[메일](mailto:me@example.md)")).toContain(
      'href="mailto:me@example.md"',
    );
  });

  it("변환용 node 객체를 HTML 속성으로 내보내지 않는다", async () => {
    const html = await renderMarkdown(
      "# 가\n\n## 나\n\n### 다\n\n#### 라\n\n문단 `코드` [링크](/a)\n\n- 목록\n\n1. 번호\n\n> 인용\n\n> [!TIP]\n> 팁\n\n---\n\n| 표 |\n|---|\n| 칸 |",
    );
    expect(html).not.toContain("[object Object]");
  });

  it("마커 뒤에 공백 두 칸이 있어도 callout 첫머리에 빈 줄을 만들지 않는다", async () => {
    const html = await renderMarkdown("> [!NOTE]  \n> 본문");

    expect(html).toContain('data-callout="note"');
    expect(html).not.toContain("<br");
  });
});
