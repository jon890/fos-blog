import type { ReactNode } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import type { Root } from "hast";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { parseMarkdownToHast } from "./markdown/unified-pipeline";
import { createMarkdownComponents } from "./markdown/components";
import { applyGlossaryTransform } from "./markdown/glossary-transform";
import { splitAtMiddleHeading } from "./markdown/middle-heading";
import "./markdown/markdown.css";
import type { MatchableGlossaryTerm } from "@/infra/db/repositories/GlossaryRepository";

interface MarkdownRendererProps {
  content: string;
  basePath: string;
  glossaryTerms?: MatchableGlossaryTerm[];
  enableGlossary?: boolean;
  /** 본문 중간의 h2 앞에 넣을 조각. 짧거나 나눌 자리가 없는 글에는 넣지 않는다. */
  middleSlot?: ReactNode;
}

export async function MarkdownRenderer({
  content,
  basePath,
  glossaryTerms = [],
  enableGlossary = true,
  middleSlot,
}: MarkdownRendererProps) {
  const tree = await parseMarkdownToHast(content);
  applyGlossaryTransform(tree, glossaryTerms, enableGlossary);
  const glossaryById = new Map(glossaryTerms.map((term) => [term.id, term]));
  const components = createMarkdownComponents(basePath, glossaryById);
  const render = (part: Root) => toJsxRuntime(part, { Fragment, jsx, jsxs, passNode: true, components });

  const parts = middleSlot ? splitAtMiddleHeading(tree) : null;
  if (!parts) return <div className="markdown">{render(tree)}</div>;

  const [before, after] = parts;
  return (
    <div className="markdown">
      {render(before)}
      {middleSlot}
      {render(after)}
    </div>
  );
}
