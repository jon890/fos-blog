// Markdown utility functions
import GithubSlugger from "github-slugger";
import type { Element as HastElement, ElementContent, Text } from "hast";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import { unified } from "unified";
import { REMARK_MATH_OPTIONS } from "./markdown-math";

const HTML_TAG_RE = /<[^>]+>/g;

/**
 * parseFrontMatter 가 `"true"` / `"false"` 를 boolean 으로 변환할 frontmatter 키 화이트리스트.
 * 새 boolean 필드 추가 시 이 set 에 등록 — 다른 필드 (title, description 등) 가
 * 우연히 `"true"` / `"false"` 값을 가져도 string 으로 유지 (plan048 review).
 */
const BOOLEAN_FRONT_MATTER_KEYS = new Set(["index"]);

/** 값을 하나만 쓰거나 여러 줄로 써도 항상 목록으로 읽는 키. */
const LIST_FRONT_MATTER_KEYS = new Set(["tags", "categories"]);

/** `[요약]` 처럼 대괄호로 감싼 값도 문자열로 읽는 키. 목록이 되면 문자열을 기대하는 동기화가 실패한다. */
const STRING_FRONT_MATTER_KEYS = new Set([
  "title",
  "date",
  "description",
  "thumbnail",
  "series",
]);

export interface FrontMatter {
  title?: string;
  date?: string;
  description?: string;
  thumbnail?: string;
  tags?: string[];
  categories?: string[];
  series?: string;
  /** YAML 파서가 `seriesOrder: 2` 를 number 로, `seriesOrder: "2"` 를 string 으로 반환할 수 있어 둘 다 허용. SyncService 에서 `Number()` + `Number.isFinite` 로 정규화. */
  seriesOrder?: number | string;
  /** false 일 때 글 페이지에 `robots: { index: false, follow: true }` 적용 — 검색엔진 색인 제외 (plan048). parseFrontMatter 의 boolean coercion 으로 frontmatter `index: false` 가 boolean false 로 변환됨. 폴더 단위 차단은 src/infra/github/file-filter.ts. */
  index?: boolean;
  [key: string]: unknown;
}

/**
 * 목록 필드의 값을 읽는다. `[a, b]`, 여러 줄로 나눈 대괄호, `- a` 줄, 값 하나를 모두 목록으로 읽는다.
 * 닫히지 않은 대괄호는 뒤따르는 필드를 삼키지 않도록 빈 목록으로 본다.
 */
function readFrontMatterList(
  firstValue: string,
  lines: string[],
  nextLine: number,
): { items: string[]; nextLine: number } {
  const stripComment = (text: string) => text.replace(/(^|\s)#.*$/, "").trim();
  const clean = (item: string) => item.trim().replace(/['"]/g, "");

  let value = stripComment(firstValue);
  let index = nextLine;
  if (!value) {
    while (index < lines.length && !stripComment(lines[index])) index++;
    if (index < lines.length && stripComment(lines[index]).startsWith("[")) {
      value = stripComment(lines[index++]);
    }
  }

  if (value.startsWith("[")) {
    let end = index;
    while (
      !value.endsWith("]") &&
      end < lines.length &&
      !/^[\w-]+:/.test(lines[end])
    ) {
      value += ` ${stripComment(lines[end++])}`;
      value = value.trimEnd();
    }
    if (!value.endsWith("]")) return { items: [], nextLine };
    const items = value.slice(1, -1).split(",").map(clean).filter(Boolean);
    return { items, nextLine: end };
  }
  if (value) return { items: [clean(value)], nextLine };

  const items: string[] = [];
  for (; index < lines.length; index++) {
    const text = stripComment(lines[index]);
    if (!text) continue;
    const item = /^-\s+(.+)$/.exec(text);
    if (!item) break;
    items.push(clean(item[1]));
  }
  return { items, nextLine: index };
}

const BLOCK_SCALAR_HEADER_RE = /^([|>])[-+\d]*(?:\s+#.*)?$/;
const FIELD_ITEM_OR_COMMENT_RE = /^\s*(?:[\w-]+:(?:\s|$)|-\s|#)/;
const QUOTED_SCALAR_RE = /^(?:"(?:[^"\\]|\\.)*"|'(?:[^']|'')*')$/;

/** `|` 나 `>` 뒤에 들여 쓴 줄을 모은다. 제목과 요약에 쓰는 값이라 끝의 줄바꿈은 늘 버린다. */
function readBlockScalar(
  style: string,
  lines: string[],
  firstLine: number,
): { value: string; nextLine: number } {
  let nextLine = firstLine;
  while (nextLine < lines.length && /^(?:\s|$)/.test(lines[nextLine])) nextLine++;

  const text = lines
    .slice(firstLine, nextLine)
    .map((line) => line.trim())
    .join("\n")
    .trim();
  const value =
    style === ">"
      ? text.replace(/\n+/g, (breaks) => breaks.slice(1) || " ")
      : text;
  return { value, nextLine };
}

/** 다음 줄로 이어 쓴 값을 공백으로 잇는다. 따옴표 밖에서는 들여 쓴 다른 필드를 삼키지 않는다. */
function readContinuedScalar(
  firstValue: string,
  lines: string[],
  firstLine: number,
): { value: string; nextLine: number } {
  let value = firstValue;
  let nextLine = firstLine;
  while (
    nextLine < lines.length &&
    /^\s+\S/.test(lines[nextLine]) &&
    !QUOTED_SCALAR_RE.test(value) &&
    (/^["']/.test(value) || !FIELD_ITEM_OR_COMMENT_RE.test(lines[nextLine]))
  ) {
    value = `${value} ${lines[nextLine++].trim()}`.trim();
  }
  return { value, nextLine };
}

/** 감싼 따옴표를 벗기고 이스케이프를 푼다. YAML 문법에 어긋난 값은 바깥 따옴표만 벗긴다. */
function unquoteScalar(value: string): string {
  const quote = value[0];
  if ((quote !== '"' && quote !== "'") || !value.endsWith(quote)) return value;

  const inner = value.slice(1, -1);
  if (!QUOTED_SCALAR_RE.test(value)) return inner;
  if (quote === "'") return inner.replace(/''/g, "'");
  try {
    return JSON.parse(value) as string;
  } catch {
    // `\~` 같은 마크다운 이스케이프는 JSON 에 없다. 그대로 두면 요약을 만들 때 푼다.
    return inner;
  }
}

// Parse frontmatter from markdown content
export function parseFrontMatter(content: string): {
  frontMatter: FrontMatter;
  content: string;
} {
  // 필드가 하나도 없는 블록도 읽는다. 놓치면 본문의 다음 구분선까지를 frontmatter 로 본다.
  const frontMatterRegex = /^---\s*\n(?:([\s\S]*?)\n)??---\s*\n/;
  const match = content.match(frontMatterRegex);

  if (!match) {
    return { frontMatter: {}, content };
  }

  const frontMatterStr = match[1] ?? "";
  const frontMatter: FrontMatter = {};

  // Simple YAML-like parsing
  const lines = frontMatterStr.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const colonIndex = line.indexOf(":");
    if (colonIndex > 0) {
      const key = line.slice(0, colonIndex).trim();
      let value = line.slice(colonIndex + 1).trim();

      if (LIST_FRONT_MATTER_KEYS.has(key)) {
        const list = readFrontMatterList(value, lines, i + 1);
        frontMatter[key] = list.items;
        i = list.nextLine - 1;
        continue;
      }

      const blockHeader = BLOCK_SCALAR_HEADER_RE.exec(value);
      if (blockHeader) {
        const block = readBlockScalar(blockHeader[1], lines, i + 1);
        frontMatter[key] = block.value;
        i = block.nextLine - 1;
        continue;
      }

      if (STRING_FRONT_MATTER_KEYS.has(key)) {
        const continued = readContinuedScalar(value, lines, i + 1);
        value = continued.value;
        i = continued.nextLine - 1;
      }

      value = unquoteScalar(value);

      // Handle arrays (simple case)
      if (
        !STRING_FRONT_MATTER_KEYS.has(key) &&
        value.startsWith("[") &&
        value.endsWith("]")
      ) {
        const arrayContent = value.slice(1, -1);
        frontMatter[key] = arrayContent
          .split(",")
          .map((item) => item.trim().replace(/['"]/g, ""));
      } else if (BOOLEAN_FRONT_MATTER_KEYS.has(key) && (value === "true" || value === "false")) {
        frontMatter[key] = value === "true";
      } else {
        frontMatter[key] = value;
      }
    }
  }

  const contentWithoutFrontMatter = content.replace(frontMatterRegex, "");
  return { frontMatter, content: contentWithoutFrontMatter };
}

/** 글 화면을 검색 색인에 넣는지 판정한다. 읽지 못한 값은 넣는 것으로 본다. */
export function isPostIndexable(frontMatter: FrontMatter): boolean {
  return frontMatter.index !== false;
}

// Extract title from markdown content
export function extractTitle(
  content: string,
  frontMatter?: FrontMatter,
): string | null {
  // First try to get title from frontmatter (재파싱 회피용 optional param)
  const fm = frontMatter ?? parseFrontMatter(content).frontMatter;
  if (fm.title) {
    return fm.title as string;
  }

  // Then try to find first h1
  const h1Match = content.match(/^#\s+(.+)$/m);
  if (h1Match) {
    return h1Match[1];
  }

  return null;
}

// Markdown 이스케이프(`\~`, `\*` 등) 를 평문으로 되돌린다.
// 본문 소스는 `~` 를 취소선으로 오인하지 않도록 `\~` 로 escape 하는데,
// 평문 description 에서는 backslash 가 그대로 노출되므로 제거한다.
function unescapeMarkdown(text: string): string {
  return text.replace(/\\([!-/:-@[-`{-~])/g, "$1");
}

type PositionedMarkdownNode = {
  type: string;
  position?: {
    start: { line: number };
    end: { line: number };
  };
  children?: PositionedMarkdownNode[];
};

const descriptionParser = unified().use(remarkParse).use(remarkGfm);
const EXCLUDED_DESCRIPTION_BLOCKS = new Set([
  "heading",
  "code",
  "thematicBreak",
  "table",
]);

function collectExcludedLines(
  node: PositionedMarkdownNode,
  excludedLines: Set<number>,
): void {
  if (EXCLUDED_DESCRIPTION_BLOCKS.has(node.type) && node.position) {
    for (
      let line = node.position.start.line;
      line <= node.position.end.line;
      line++
    ) {
      excludedLines.add(line);
    }
    return;
  }

  for (const child of node.children ?? []) {
    collectExcludedLines(child, excludedLines);
  }
}

// 링크 글자의 대괄호와 주소의 괄호는 한 겹까지 짝을 맞춘다.
const MARKDOWN_LINK_RE =
  /\[((?:[^[\]]|\[[^[\]]*\])*)\]\((?:[^()]|\([^()]*\))+\)/g;
const NAVIGATION_LABEL = String.raw`(?:이전|다음)\s*(?:글|편)|시리즈\s*(?:전체\s*)?(?:목차|목록)`;
const NAVIGATION_LABEL_RE = new RegExp(NAVIGATION_LABEL, "g");
/** 이름표 뒤에 조사가 붙은 "이전 글에서 다룬" 같은 글 제목은 이동 링크로 보지 않는다. */
const NAVIGATION_LINK_TEXT_RE = new RegExp(
  String.raw`^[\s\p{P}\p{S}]*(?:${NAVIGATION_LABEL})(?![\p{L}\p{N}])`,
  "u",
);
const PROSE_CHARACTER_RE = /[\p{L}\p{N}]/u;

/** 이전 글, 다음 글, 시리즈 목차로 가는 링크만 있는 줄인지 본다. */
function isNavigationLine(line: string): boolean {
  let linkCount = 0;
  let hasLabel = false;
  const outsideLinks = stripLeadingMarkers(line)
    .replace(MARKDOWN_LINK_RE, (_, text: string) => {
      linkCount++;
      hasLabel ||= NAVIGATION_LINK_TEXT_RE.test(text);
      return " ";
    })
    .replace(NAVIGATION_LABEL_RE, () => {
      hasLabel = true;
      return " ";
    })
    .replace(/없음/g, " "); // 첫 글과 마지막 글의 "이전 글: 없음"

  return linkCount > 0 && hasLabel && !PROSE_CHARACTER_RE.test(outsideLinks);
}

/** 문장 중간에서 줄이 바뀌어 링크만 남은 줄은 넣지 않는다. */
function findNavigationLines(lines: string[]): Set<number> {
  const navigationLines = new Set<number>();
  lines.forEach((line, index) => {
    const startsBlock =
      index === 0 ||
      lines[index - 1].trim() === "" ||
      navigationLines.has(index - 1) ||
      stripLeadingMarkers(line) !== line;
    if (startsBlock && isNavigationLine(line)) navigationLines.add(index);
  });
  return navigationLines;
}

function collectProseLines(markdown: string): string[] {
  const tree = descriptionParser.parse(markdown) as PositionedMarkdownNode;
  const excludedLines = new Set<number>();
  collectExcludedLines(tree, excludedLines);

  const lines = markdown.split(/\r?\n/);
  const proseLines = lines.map((line, index) =>
    excludedLines.has(index + 1) || /^ {0,3}\|/.test(line) ? "" : line,
  );

  const navigationLines = findNavigationLines(proseLines);
  const withoutNavigation = () =>
    proseLines.filter((_, index) => !navigationLines.has(index));

  // 이동 링크 줄 뒤의 인용도 첫머리 인용이다. 인용 안의 이동 링크는 인용 전체를 뺄지 정하는 데 쓰므로 건너뛰지 않는다.
  const isQuote = (line: string) => /^ {0,3}>/.test(line);
  const firstBlockStart = proseLines.findIndex(
    (line, index) =>
      line.trim() !== "" && (!navigationLines.has(index) || isQuote(line)),
  );
  if (firstBlockStart === -1) return withoutNavigation();

  let firstBlockEnd = firstBlockStart;
  while (
    firstBlockEnd < proseLines.length &&
    proseLines[firstBlockEnd].trim() !== ""
  ) {
    firstBlockEnd++;
  }

  const firstBlock = proseLines.slice(firstBlockStart, firstBlockEnd);
  const isOpeningQuote = isQuote(firstBlock[0]);
  const hasLink = /(^|[^!])\[[^\]\n]+\]\([^)]+\)/.test(
    firstBlock.join("\n"),
  );

  if (isOpeningQuote && hasLink) {
    proseLines.fill("", firstBlockStart, firstBlockEnd);
  }

  return withoutNavigation();
}

function stripLeadingMarkers(line: string): string {
  let stripped = line;

  while (true) {
    const next = stripped
      .replace(/^ {0,3}(?:>[ \t]?)+/, "")
      .replace(/^\s*(?:[-*+]|\d+[.)])[ \t]+/, "");
    if (next === stripped) return stripped;
    stripped = next;
  }
}

// Extract description from markdown content
// 추출 규칙과 이유는 docs/features/content-sync/design.md 의 "글 요약 텍스트" 참고.
export function extractDescription(
  content: string,
  maxLength: number = 200,
  parsed?: { frontMatter: FrontMatter; content: string },
): string {
  const { frontMatter, content: mainContent } =
    parsed ?? parseFrontMatter(content);

  if (frontMatter.description) {
    return unescapeMarkdown(
      frontMatter.description.replace(HTML_TAG_RE, " ").replace(/\s+/g, " ").trim(),
    );
  }

  const proseLines = collectProseLines(
    unescapeMarkdown(mainContent).replace(HTML_TAG_RE, " "),
  );
  const plainText = proseLines
    .map(stripLeadingMarkers)
    .join(" ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, "") // Remove images before link conversion
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1") // Replace links with text
    .replace(/[*_`~]/g, "") // Remove formatting
    .replace(/\s+/g, " ") // Collapse repeated whitespace from tag removal
    .trim();

  if (plainText.length > maxLength) {
    return plainText.slice(0, maxLength).trim() + "...";
  }

  return plainText;
}

// Get reading time estimate
export function getReadingTime(content: string): number {
  const wordsPerMinute = 200;
  const wordCount = content.split(/\s+/).length;
  return Math.ceil(wordCount / wordsPerMinute);
}

// Generate table of contents from markdown
export interface TocItem {
  level: number;
  text: string;
  slug: string;
}

/**
 * Markdown 본문의 선두 H1 라인 + 뒤이은 공백 라인을 제거한다.
 * 화면이 제목을 따로 `<h1>` 으로 그리므로, 그대로 두면 한 페이지에 H1 이 두 개가 된다.
 * 원본 저장소는 `# 제목` 으로 시작하는 관행을 지키게 두고 렌더링하기 직전에만 뺀다.
 * 본문 중간의 H1 은 절 구분이라 남긴다. 목차도 이 함수를 거친 본문으로 만든다.
 */
export function stripLeadingH1(content: string): string {
  const lines = content.split("\n");
  let i = 0;
  while (i < lines.length && lines[i].trim() === "") i++;
  if (i >= lines.length) return content;
  if (!/^#\s+.+$/.test(lines[i])) return content;
  i++;
  while (i < lines.length && lines[i].trim() === "") i++;
  return lines.slice(i).join("\n");
}

type HeadingSourceNode = {
  type: string;
  depth?: number;
  value?: string;
  identifier?: string;
  children?: HeadingSourceNode[];
};

const headingParser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkMath, REMARK_MATH_OPTIONS);

/** 화면에 글자로 나오는 부분만 모은다. 링크 주소와 HTML 태그는 뺀다. */
function headingText(
  node: HeadingSourceNode,
  footnoteText: (identifier: string) => string,
): string {
  if (node.type === "html") return "";
  if (node.type === "footnoteReference") {
    return footnoteText(node.identifier ?? "");
  }
  return (
    node.value ??
    (node.children ?? [])
      .map((child) => headingText(child, footnoteText))
      .join("")
  );
}

/**
 * 본문 렌더링과 같은 파서로 제목을 찾아 rehype-slug 가 붙이는 id 와 같은 slug 를 만든다.
 * 인용문이나 목록 안의 제목은 목차에 넣지 않지만, 같은 제목의 번호가 본문과 어긋나지 않게 slug 는 센다.
 */
export function generateTableOfContents(content: string): TocItem[] {
  const toc: TocItem[] = [];
  const slugger = new GithubSlugger();

  // 본문은 각주를 처음 나온 순서로 번호 매기고, 제목 안의 번호는 id 에 포함된다.
  const footnoteNumbers = new Map<string, number>();
  const footnoteNumber = (identifier: string): string => {
    const number = footnoteNumbers.get(identifier) ?? footnoteNumbers.size + 1;
    footnoteNumbers.set(identifier, number);
    return String(number);
  };

  const visit = (node: HeadingSourceNode, isTopLevel: boolean): void => {
    // 각주 설명은 본문 끝에 렌더링된다.
    if (node.type === "footnoteDefinition") return;
    if (node.type === "footnoteReference") footnoteNumber(node.identifier ?? "");
    if (node.type === "heading" && node.depth !== undefined) {
      const slug = slugger.slug(headingText(node, footnoteNumber));
      if (isTopLevel) {
        toc.push({ level: node.depth, text: headingText(node, () => ""), slug });
      }
      return;
    }
    node.children?.forEach((child) => visit(child, false));
  };

  const root: HeadingSourceNode = headingParser.parse(content);
  root.children?.forEach((node) => visit(node, true));
  return toc;
}

// ============================================================
// Hast helpers for rehype-pretty-code integration
// ============================================================

/**
 * hast 트리에서 모든 text node 값을 이어붙임.
 * pretty-code 가 wrapping 한 [data-line] span 뒤에는 \n 삽입 (clipboard 복사 라인 보존).
 */
export function extractRawText(node: HastElement | ElementContent): string {
  if (node.type === "text") return (node as Text).value;
  if (node.type !== "element") return "";
  const el = node as HastElement;
  const isLine = el.properties?.["data-line"] !== undefined;
  const inner = (el.children ?? []).map(extractRawText).join("");
  return isLine ? inner + "\n" : inner;
}

/**
 * hast 서브트리에서 지정 tagName 의 첫 번째 element 를 찾아 텍스트 content 반환.
 * pretty-code 의 figcaption (filename) 추출에 사용.
 */
export function findChildText(
  node: HastElement,
  tagName: string,
): string | undefined {
  function search(n: HastElement | ElementContent): string | undefined {
    if (n.type !== "element") return undefined;
    const el = n as HastElement;
    if (el.tagName === tagName) {
      return (el.children ?? [])
        .filter((c): c is Text => c.type === "text")
        .map((c) => c.value)
        .join("");
    }
    for (const child of el.children ?? []) {
      const result = search(child);
      if (result !== undefined) return result;
    }
    return undefined;
  }
  return search(node);
}

/**
 * hast 서브트리에서 첫 번째 <code> element 의 지정 data-* 속성 값 반환.
 * pretty-code 의 data-language / data-theme 추출에 사용.
 */
export function findCodeProp(
  node: HastElement,
  propName: string,
): string | undefined {
  function search(n: HastElement | ElementContent): string | undefined {
    if (n.type !== "element") return undefined;
    const el = n as HastElement;
    if (el.tagName === "code") {
      const val = el.properties?.[propName];
      return typeof val === "string" ? val : undefined;
    }
    for (const child of el.children ?? []) {
      const result = search(child);
      if (result !== undefined) return result;
    }
    return undefined;
  }
  return search(node);
}
