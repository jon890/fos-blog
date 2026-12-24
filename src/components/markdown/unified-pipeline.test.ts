import { describe, it, expect, vi } from "vitest";

// vitest node 환경에서 server-only 가드 우회
vi.mock("server-only", () => ({}));

import type { Root, Element, RootContent } from "hast";
import { toHtml } from "hast-util-to-html";
import { generateTableOfContents } from "@/lib/markdown";
import { parseMarkdownToHast } from "./unified-pipeline";

// hast 트리 탐색 헬퍼 — Element.children(ElementContent[]) ⊂ RootContent[]
// 이므로 widening cast 안전. parent가 Element | Root 유니온일 때 .children
// 추론이 ElementContent[] | RootContent[] 로 갈라져 직접 .find() 불가 → 단언 필요.
function isElement(node: RootContent): node is Element {
  return node.type === "element";
}
function findChildElement(parent: Element | Root, tagName: string): Element | undefined {
  return (parent.children as RootContent[]).find(
    (c): c is Element => isElement(c) && c.tagName === tagName,
  );
}

describe("rehype-pretty-code output structure (regression guard for plan017)", () => {
  it("produces span tokens with --shiki-light + --shiki-dark CSS variables", async () => {
    const tree: Root = await parseMarkdownToHast("```ts\nconst x = 42;\n```");

    // figure > pre > code > span[data-line] > span[style="--shiki-..."]
    const figure = findChildElement(tree, "figure");
    expect(figure?.properties?.["data-rehype-pretty-code-figure"]).toBeDefined();
    if (!figure) throw new Error("figure missing");

    const pre = findChildElement(figure, "pre");
    expect(pre?.properties?.["data-language"]).toBe("ts");
    expect(String(pre?.properties?.["data-theme"] ?? "")).toContain("github-light");
    expect(String(pre?.properties?.["data-theme"] ?? "")).toContain("github-dark");
    if (!pre) throw new Error("pre missing");

    const code = findChildElement(pre, "code");
    if (!code) throw new Error("code missing");
    const lineSpan = code.children.find(
      (c): c is Element =>
        isElement(c) && c.tagName === "span" && c.properties?.["data-line"] !== undefined,
    );
    expect(lineSpan).toBeDefined();
    if (!lineSpan) throw new Error("lineSpan missing");

    // 토큰 span 들이 --shiki-light + --shiki-dark CSS 변수를 inline style 로 보유
    const tokenSpans = lineSpan.children.filter(
      (c): c is Element => isElement(c) && c.tagName === "span",
    );
    expect(tokenSpans.length).toBeGreaterThan(0);
    const styleStrs = tokenSpans.map((s) => String(s.properties?.style ?? ""));
    expect(styleStrs.some((s) => s.includes("--shiki-light"))).toBe(true);
    expect(styleStrs.some((s) => s.includes("--shiki-dark"))).toBe(true);
  });

  it("does NOT add .shiki className (selector contract held by globals.css)", async () => {
    const tree: Root = await parseMarkdownToHast("```ts\nconst x = 42;\n```");
    const figure = findChildElement(tree, "figure");
    if (!figure) throw new Error("figure missing");
    const pre = findChildElement(figure, "pre");

    // .shiki className 부재가 globals.css 의 .code-card-body pre span 셀렉터 선택의 근거.
    // 이게 깨지면 (= rehype-pretty-code 가 .shiki 부여하기 시작하면) globals.css 도 다시 검토 필요.
    // hast Properties.className 은 string[] | string | number 가능 — Array.isArray 가드로 안전 검증.
    const rawClassName = pre?.properties?.className;
    const className = Array.isArray(rawClassName) ? rawClassName : [];
    expect(className).not.toContain("shiki");
  });
});

describe("KaTeX math rendering", () => {
  it("인라인 수식 $$x^2$$ 가 span.katex 으로 변환", async () => {
    const md = "이것은 $$x^2$$ 수식.";
    const tree = await parseMarkdownToHast(md);
    const html = toHtml(tree);
    expect(html).toContain('class="katex"');
    expect(html).toContain("x");
  });

  it("한 문장에 있는 금액 두 개의 $ 는 수식이 되지 않고 그대로 남는다", async () => {
    const md = "cache read $0.10 대 기본 입력 $1.00 이다.";
    const html = toHtml(await parseMarkdownToHast(md));
    expect(html).toContain("$0.10 대 기본 입력 $1.00");
    expect(html).not.toContain("katex");
  });

  it("블록 수식 $$...$$ 가 span.katex-display 으로 변환", async () => {
    // remark-math 는 $$ 가 독립 줄일 때 mathFlow(display) 로 인식
    const md = "$$\n\\int_0^1 x\\,dx\n$$";
    const tree = await parseMarkdownToHast(md);
    const html = toHtml(tree);
    expect(html).toContain("katex-display");
  });

  it("invalid LaTeX 은 빨간 텍스트 fallback (throwOnError: false)", async () => {
    const md = "$$\\frac{1}$$";
    const tree = await parseMarkdownToHast(md);
    const html = toHtml(tree);
    // rehype-katex 버전마다 fallback 표현이 다름: className `katex-error` 또는 inline `color:#cc0000`.
    // 둘 중 하나라도 출현하면 OK. 위 await 가 throw 안 한 사실 자체가 throwOnError:false 동작을 증명.
    expect(html).toMatch(/katex-error|color\s*:\s*#?cc0000/i);
  });

  it("근호, 중괄호, 취소선은 svg 로 그려지므로 sanitize 뒤에도 남는다", async () => {
    const html = toHtml(
      await parseMarkdownToHast(
        "$$\\sqrt{x}$$ 와 $$\\overbrace{a+b}$$ 와 $$\\cancel{y}$$",
      ),
    );
    expect(html).toMatch(/class="mord sqrt".*?<svg[^>]* viewBox="[^"]+"[^>]*><path d="[^"]+"/);
    expect(html.match(/<svg/g)).toHaveLength(5);
    expect(html).toMatch(/<line x1="0"[^>]* stroke-width="[^"]+"/);
  });

  it("KaTeX 출력 className 이 sanitize 통과 (katex prefix)", async () => {
    const md = "$$a + b$$";
    const tree = await parseMarkdownToHast(md);
    const html = toHtml(tree);
    // sanitize 후에도 katex 클래스 유지
    expect(html).toMatch(/class="[^"]*katex[^"]*"/);
  });
});

describe("목차와 본문 제목", () => {
  it("목차의 slug는 렌더링한 제목의 id와 같아 목차 링크가 이동한다", async () => {
    const markdown = [
      "```bash\n# 설치\n## 설치\n```",
      "## 설치",
      "## Redis ([Cache-Aside](../cache-aside.md))",
      "### `@Transactional` **주의**",
      "## List<String> 변환",
      "> ## 요약",
      "## 요약",
      "## 설치",
      "본문 각주[^b]",
      "## 각주 제목[^a]",
      "## $$\\frac{a}{b}$$ 비율",
      "[^a]: 설명",
      "[^b]: 설명",
    ].join("\n\n");

    const tree = await parseMarkdownToHast(markdown);
    const headingIds = (tree.children as RootContent[])
      .filter((node): node is Element => isElement(node) && /^h[1-6]$/.test(node.tagName))
      .filter((heading) => heading.properties.id !== "footnote-label")
      .map((heading) => heading.properties.id);

    expect(generateTableOfContents(markdown).map(({ slug }) => slug)).toEqual(
      headingIds,
    );
  });
});
