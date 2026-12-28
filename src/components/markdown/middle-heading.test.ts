import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import type { Root } from "hast";
import { extractRawText } from "@/lib/markdown";
import { MIN_ARTICLE_LENGTH, MIN_SIDE_LENGTH, splitAtMiddleHeading } from "./middle-heading";
import { parseMarkdownToHast } from "./unified-pipeline";

const prose = (length: number) => "가".repeat(length);
const section = (title: string, length: number) => `## ${title}\n\n${prose(length)}`;
const article = (...blocks: string[]) => blocks.join("\n\n");

const textOf = (tree: Root) => tree.children.map((node) => (node.type === "element" ? extractRawText(node) : ""));

/** 나눈 자리 바로 뒤의 소제목. 나누지 않았으면 null 이다. */
async function middleHeading(markdown: string): Promise<string | null> {
  const parts = splitAtMiddleHeading(await parseMarkdownToHast(markdown));
  if (!parts) return null;
  const [first] = parts[1].children;
  return first.type === "element" && first.tagName === "h2" ? extractRawText(first) : "h2 가 아님";
}

describe("글 중간의 소제목 고르기", () => {
  it("긴 글은 길이의 절반에 가장 가까운 소제목 앞에서 나눈다", async () => {
    const markdown = article(section("하나", 1500), section("둘", 1000), section("셋", 1000), section("넷", 1500));

    expect(await middleHeading(markdown)).toBe("셋");
  });

  it("소제목의 순서가 아니라 글자 수로 절반을 잰다", async () => {
    const markdown = article(section("하나", 2600), section("둘", 600), section("셋", 600), section("넷", 600));

    expect(await middleHeading(markdown)).toBe("둘");
  });

  it("나눈 두 조각을 이으면 원래 본문과 같다", async () => {
    const tree = await parseMarkdownToHast(article(prose(300), section("하나", 1500), section("둘", 1500)));
    const parts = splitAtMiddleHeading(tree);

    expect(parts?.flatMap((part) => part.children)).toEqual(tree.children);
  });

  it("공백을 뺀 글자 수가 기준에 하나라도 모자란 짧은 글은 나누지 않는다", async () => {
    const half = MIN_ARTICLE_LENGTH / 2 - 1; // 제목 한 글자를 뺀 길이
    const spaced = article(section("가", half), section("나", half - 1).replace(/가/g, "가 "));

    expect(await middleHeading(article(section("가", half), section("나", half)))).toBe("나");
    expect(await middleHeading(spaced)).toBeNull();
  });

  it.each([
    ["소제목이 없으면", prose(4000)],
    ["소제목이 하나면", article(prose(2000), section("하나", 2000))],
    ["h3 만 여럿이면", article(prose(2000), `### 하나\n\n${prose(1000)}`, `### 둘\n\n${prose(1000)}`)],
  ])("%s 긴 글이라도 나누지 않는다", async (_name, markdown) => {
    expect(await middleHeading(markdown)).toBeNull();
  });

  it("첫 소제목이 절반에 가장 가까워도 그 앞은 고르지 않는다", async () => {
    const markdown = article(prose(2000), section("하나", 1000), section("둘", 1000));

    expect(await middleHeading(markdown)).toBe("둘");
  });

  it("글 끝의 짧은 참고 절 앞에서는 나누지 않는다", async () => {
    expect(await middleHeading(article(section("본문", 4000), section("참고", MIN_SIDE_LENGTH - 3)))).toBeNull();
  });

  it("글 앞쪽의 짧은 절 바로 뒤에서는 나누지 않는다", async () => {
    expect(await middleHeading(article(section("요약", MIN_SIDE_LENGTH - 3), section("본문", 4000)))).toBeNull();
  });

  it.each([
    ["코드 블록", "```bash\n## 가짜\necho hi\n```"],
    ["인용", "> ## 가짜\n>\n> 인용한 글"],
    ["목록", "- 항목\n\n  ## 가짜"],
    ["접는 글", "<details>\n\n## 가짜\n\n</details>"],
    ["표", "| ## 가짜 |\n| --- |\n| 칸 |"],
  ])("%s 안의 ## 은 소제목으로 보지 않는다", async (_name, block) => {
    const markdown = article(section("하나", 1500), prose(500), block, prose(500), section("둘", 1000));

    expect(await middleHeading(markdown)).toBe("둘");
  });

  it("각주의 숨은 제목 앞에서는 나누지 않는다", async () => {
    const markdown = article(section("하나", 2000), "각주[^1]", `[^1]: ${prose(1500)}`);
    const tree = await parseMarkdownToHast(markdown);

    expect(textOf(tree).join("")).toContain("Footnotes");
    expect(splitAtMiddleHeading(tree)).toBeNull();
  });
});
