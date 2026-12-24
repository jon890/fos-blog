import "server-only";

import type { Components } from "hast-util-to-jsx-runtime";
import type { Element as HastElement, ElementContent } from "hast";
import type { MatchableGlossaryTerm } from "@/infra/db/repositories/GlossaryRepository";

// 시그니처는 baseline 부분형 그대로 유지 (hast ElementContent 강제 시 9개 test fixture 가
// tagName/children 필수 위반 → strict TS 깨짐)
type HastChild = {
  type: string;
  properties?: {
    className?: string[];
    "data-language"?: string;
    [key: string]: unknown;
  };
};
import { LightboxImage } from "@/components/lightbox/LightboxImage";
import { CodeCard } from "../CodeCard";
import { Mermaid } from "../Mermaid";
import { GlossaryTooltip } from "../glossary/GlossaryTooltip";
import { resolveMarkdownLink } from "@/lib/resolve-markdown-link";
import {
  extractRawText,
  findCodeProp,
} from "@/lib/markdown";

// ==================================================
// Mermaid helper — data-language 기반 (rehype-pretty-code 적용 후)
// ==================================================

/**
 * ISSUE-001 regression guard.
 * rehype-pretty-code 이전: children 의 code.language-mermaid className 검사.
 * rehype-pretty-code 이후: pre 의 data-language 속성 검사.
 * 두 방식 모두 지원하므로 회귀 테스트는 그대로 통과.
 *
 * 시그니처는 baseline 부분형 그대로 유지 (HastElement 강제 시 9개 test fixture 가
 * tagName/type 필수 위반 → strict TS 깨짐).
 */
export function isMermaidPreNode(node: {
  children?: HastChild[];
  properties?: Record<string, unknown>;
}): boolean {
  // 신규: pretty-code 가 pre 에 부여하는 data-language 속성 검사
  if (node?.properties?.["data-language"] === "mermaid") return true;
  // 기존 fallback: children 의 className 검사 (레거시 호환)
  return (
    node?.children?.some(
      (child) =>
        child.type === "element" &&
        child.properties?.className?.includes("language-mermaid"),
    ) ?? false
  );
}

/**
 * 코드 블록의 원문을 되돌린다. 복사와 Mermaid 렌더링에 쓴다.
 * pretty-code 는 줄마다 [data-line] span 을 만들고 그 사이에 \n 을 두며, 빈 줄은 공백 한 칸으로 채운다.
 * extractRawText 가 줄 끝에 \n 을 붙이므로 줄만 모아야 빈 줄이 더 생기지 않는다.
 */
function extractCodeText(figure: HastElement): string {
  const code = findElement(figure, "code");
  return (code?.children ?? [])
    .filter(
      (child) =>
        child.type === "element" && child.properties["data-line"] !== undefined,
    )
    .map(extractRawText)
    .join("")
    .replace(/\n$/, "")
    .replace(/^ $/gm, "");
}

function isCodeTitle(node: ElementContent): boolean {
  return (
    node.type === "element" &&
    node.properties["data-rehype-pretty-code-title"] !== undefined
  );
}

function findElement(
  parent: HastElement,
  tagName: string,
): HastElement | undefined {
  for (const child of parent.children) {
    if (child.type !== "element") continue;
    const found =
      child.tagName === tagName ? child : findElement(child, tagName);
    if (found) return found;
  }
  return undefined;
}

// ==================================================
// createMarkdownComponents factory
// ==================================================

export function createMarkdownComponents(
  basePath: string,
  glossaryById: ReadonlyMap<string, MatchableGlossaryTerm> = new Map(),
): Partial<Components> {
  // passNode 로 받은 node 를 태그에 넘기면 본문 구조 전체가 페이지 데이터에 겹쳐 실린다. 쓰지 않는 곳에서도 꺼내 버린다.
  return {
    // --------------------------------------------------
    // figure — rehype-pretty-code 가 wrap 한 figure 처리
    // --------------------------------------------------
    figure: ({ children, node, ...props }) => {
      const hastNode = node as HastElement | undefined;
      const isPrettyCodeFigure =
        hastNode?.properties?.["data-rehype-pretty-code-figure"] !== undefined;

      if (!isPrettyCodeFigure || !hastNode) {
        return <figure {...props}>{children}</figure>;
      }

      const language = findCodeProp(hastNode, "data-language");

      // mermaid 블록 → raw text 추출 후 Mermaid 컴포넌트로 라우팅
      if (language === "mermaid") {
        const chartText = extractCodeText(hastNode);
        return <Mermaid chart={chartText} />;
      }

      const title = hastNode.children.find(isCodeTitle);
      const filename = title && extractRawText(title);
      const rawCode = extractCodeText(hastNode);
      const variant: "code" | "diff" | "terminal" =
        language === "diff"
          ? "diff"
          : language === "bash" ||
              language === "sh" ||
              language === "shell" ||
              language === "zsh"
            ? "terminal"
            : "code";

      return (
        <CodeCard
          filename={filename}
          language={language}
          rawCode={rawCode}
          variant={variant}
        >
          {children}
        </CodeCard>
      );
    },

    // 파일명은 CodeCard 머리에 표시하므로 본문에서는 뺀다.
    figcaption: ({ children, node, ...props }) =>
      node && isCodeTitle(node as HastElement) ? null : (
        <figcaption {...props}>{children}</figcaption>
      ),

    // --------------------------------------------------
    // pre — mermaid guard (pretty-code 거치지 않은 경우 대비)
    // --------------------------------------------------
    pre: ({ children, node, ...props }) => {
      if (
        isMermaidPreNode(
          node as { children?: HastChild[]; properties?: Record<string, unknown> },
        )
      ) {
        return <>{children}</>;
      }
      // pretty-code 가 처리한 pre 는 figure 핸들러에서 이미 처리됨.
      return <pre {...props}>{children}</pre>;
    },

    // --------------------------------------------------
    // code — inline code (bypassInlineCode:true 로 pretty-code 미처리)
    // --------------------------------------------------
    code: ({ node: _node, className, children, ...props }) => {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    },

    abbr: ({ children, node, ...props }) => {
      const glossaryId = String(
        (node as HastElement | undefined)?.properties?.dataGlossaryId ?? "",
      );
      const glossary = glossaryById.get(glossaryId);

      if (!glossary) return <abbr {...props}>{children}</abbr>;
      return (
        <GlossaryTooltip
          id={glossary.id}
          term={glossary.term}
          fullName={glossary.fullName}
          summary={glossary.summary}
        >
          {children}
        </GlossaryTooltip>
      );
    },

    // --------------------------------------------------
    // Headings
    // --------------------------------------------------
    h1: ({ node: _node, children, ...props }) => (
      <h1
        className="text-2xl md:text-4xl font-bold mt-8 mb-4 pb-2 border-b border-gray-200 dark:border-gray-800"
        {...props}
      >
        {children}
      </h1>
    ),
    h2: ({ node: _node, children, ...props }) => (
      <h2 className="text-xl md:text-3xl font-bold mt-8 mb-4" {...props}>
        {children}
      </h2>
    ),
    h3: ({ node: _node, children, ...props }) => (
      <h3 className="text-lg md:text-2xl font-bold mt-6 mb-3" {...props}>
        {children}
      </h3>
    ),
    h4: ({ node: _node, children, ...props }) => (
      <h4 className="text-base md:text-xl font-bold mt-4 mb-2" {...props}>
        {children}
      </h4>
    ),
    p: ({ node: _node, children, ...props }) => (
      <p className="my-4 leading-7" {...props}>
        {children}
      </p>
    ),
    ul: ({ node: _node, children, ...props }) => (
      <ul className="my-4 ml-6 list-disc space-y-2" {...props}>
        {children}
      </ul>
    ),
    ol: ({ node: _node, children, ...props }) => (
      <ol className="my-4 ml-6 list-decimal space-y-2" {...props}>
        {children}
      </ol>
    ),
    li: ({ node: _node, children, ...props }) => (
      <li className="leading-7" {...props}>
        {children}
      </li>
    ),
    a: ({ node: _node, children, href, ...props }) => {
      const isExternal = /^https?:\/\//i.test(href ?? "");
      const hasScheme = /^[a-z][a-z\d+.-]*:/i.test(href ?? "");
      const isAnchor = href?.startsWith("#");
      const isRelativeMd =
        !hasScheme && !isAnchor && /\.mdx?($|#)/.test(href ?? "");

      const resolvedHref =
        isRelativeMd && basePath && href
          ? resolveMarkdownLink(href, basePath)
          : href;

      return (
        <a
          href={resolvedHref}
          className="text-blue-600 dark:text-blue-400 hover:underline"
          target={isExternal ? "_blank" : undefined}
          rel={isExternal ? "noopener noreferrer" : undefined}
          {...props}
        >
          {children}
        </a>
      );
    },
    blockquote: ({ node: _node, children, ...props }) => {
      // callout(GitHub alert)은 globals.css 의 .callout 규칙이 스타일을 소유한다.
      if ("data-callout" in props) {
        return <blockquote {...props}>{children}</blockquote>;
      }
      return (
        <blockquote
          className="my-4 pl-4 border-l-4 border-blue-500 bg-gray-50 dark:bg-gray-900 py-2 italic"
          {...props}
        >
          {children}
        </blockquote>
      );
    },
    table: ({ node: _node, children, ...props }) => (
      <div className="prose-table-wrapper my-4 -mx-4 overflow-x-auto md:mx-0">
        <table
          className="min-w-[32rem] mx-4 border border-gray-200 dark:border-gray-800 rounded-lg md:mx-0 md:min-w-full"
          {...props}
        >
          {children}
        </table>
      </div>
    ),
    thead: ({ node: _node, children, ...props }) => (
      <thead className="bg-gray-50 dark:bg-gray-900" {...props}>
        {children}
      </thead>
    ),
    th: ({ node: _node, children, ...props }) => (
      <th
        className="px-4 py-2 text-left font-semibold border-b border-gray-200 dark:border-gray-800"
        {...props}
      >
        {children}
      </th>
    ),
    td: ({ node: _node, children, ...props }) => (
      <td
        className="px-4 py-2 border-b border-gray-200 dark:border-gray-800"
        {...props}
      >
        {children}
      </td>
    ),
    img: ({ src, alt }) => {
      if (typeof src !== "string" || !src) return null;
      return <LightboxImage src={src} alt={alt || ""} />;
    },
    hr: ({ node: _node, ...props }) => (
      <hr className="my-8 border-gray-200 dark:border-gray-800" {...props} />
    ),
  };
}
