import "server-only";
import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkRehype from "remark-rehype";
import rehypeSlug from "rehype-slug";
import rehypeRaw from "rehype-raw";
import rehypeKatex from "rehype-katex";
import rehypePrettyCode from "rehype-pretty-code";
import rehypeSanitize from "rehype-sanitize";
import type { Element, Root as HastRoot } from "hast";
import { PRETTY_CODE_OPTIONS } from "./pretty-code-options";
import { rehypeGroupCodeTabs, rehypeMarkCodeTabs } from "./rehype-code-tabs";
import { rehypeGithubAlert } from "./rehype-github-alert";
import { sanitizeSchema } from "./sanitize-schema";
import { REMARK_MATH_OPTIONS } from "@/lib/markdown-math";

/**
 * ```ts title="a.ts" {2} 의 언어 뒤 문구를 속성으로 옮긴다.
 * 이 문구는 node.data 에 있는데 rehype-raw 가 HTML 을 다시 해석하며 data 를 버린다.
 * pretty-code 는 metastring 속성도 읽는다.
 */
function rehypeKeepCodeMeta() {
  return (tree: HastRoot) => {
    const walk = (node: HastRoot | Element) => {
      for (const child of node.children) {
        if (child.type !== "element") continue;
        const meta = child.data && "meta" in child.data ? child.data.meta : null;
        if (child.tagName === "code" && typeof meta === "string") {
          child.properties.metastring = meta;
        }
        walk(child);
      }
    };
    walk(tree);
  };
}

// unified().use()... 의 실제 반환 타입을 그대로 캡처 (Processor 제네릭 파라미터 수동 지정 회피)
async function buildProcessor() {
  return unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkMath, REMARK_MATH_OPTIONS)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(rehypeKeepCodeMeta)
    .use(rehypeRaw)
    .use(rehypeGithubAlert) // sanitize 전에 callout class 를 부여 (sanitize-schema 가 blockquote class 허용)
    .use(rehypeSlug) // KaTeX 전에 붙인다. 뒤에 붙이면 수식이 든 제목의 id 가 조판 순서대로 만들어져 목차 slug 와 어긋난다.
    .use(rehypeKatex, { output: "html" }) // throwOnError: rehype-katex 7.x 가 내부 기본값 false 로 고정 (Options 타입에서 Omit)
    .use(rehypeMarkCodeTabs) // pretty-code 가 metastring 을 지우기 전에 탭 이름을 옮긴다
    .use(rehypePrettyCode, PRETTY_CODE_OPTIONS)
    .use(rehypeSanitize, sanitizeSchema) // slug 와 pretty-code 의 출력까지 거른다. 뒤에는 원문의 HTML 을 되살리지 않는 단계만 둔다
    .use(rehypeGroupCodeTabs);
}

type UnifiedProcessor = Awaited<ReturnType<typeof buildProcessor>>;

// module-level singleton — 다중 동시 요청 시 race 방지 (Promise 자체 공유)
let processorPromise: Promise<UnifiedProcessor> | null = null;

function getProcessor(): Promise<UnifiedProcessor> {
  if (!processorPromise) {
    processorPromise = buildProcessor();
  }
  return processorPromise;
}

export async function parseMarkdownToHast(markdown: string): Promise<HastRoot> {
  const processor = await getProcessor();
  const tree = await processor.run(processor.parse(markdown));
  return tree as HastRoot;
}
