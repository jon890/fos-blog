import type { Element, ElementContent, Root, RootContent } from "hast";

declare module "hast" {
  interface ElementData {
    /** 코드 블록에 적은 `tab="이름"` 의 이름 */
    codeTab?: string;
  }
}

const TAB_META = /(?:^|\s)tab=(?:"([^"]*)"|'([^']*)')/;

/** pretty-code 가 탭 이름을 글자 강조 같은 다른 지정으로 읽지 않게 뺀다. */
export function removeTabMeta(meta: string): string {
  return meta.replace(TAB_META, "");
}

/**
 * 코드 블록의 탭 이름을 pre 의 data 에 옮긴다. rehype-raw 뒤, pretty-code 앞에 둔다.
 * data 는 sanitize 를 지나도 남고 본문의 HTML 로는 만들 수 없어, 허용 속성을 늘리지 않아도 된다.
 */
export function rehypeMarkCodeTabs() {
  return (tree: Root) => markTabs(tree);
}

function markTabs(parent: Root | Element) {
  for (const child of parent.children) {
    if (child.type !== "element") continue;
    const name = child.tagName === "pre" ? readTabName(child) : undefined;
    if (name) child.data = { ...child.data, codeTab: name };
    markTabs(child);
  }
}

function readTabName(pre: Element): string | undefined {
  const code = pre.children.find((child): child is Element => child.type === "element" && child.tagName === "code");
  if (!code) return undefined;
  const { className, metastring } = code.properties;
  // 다이어그램은 숨은 칸에서 크기를 잴 수 없어 탭으로 묶지 않는다.
  if (Array.isArray(className) && className.includes("language-mermaid")) return undefined;
  const match = typeof metastring === "string" ? TAB_META.exec(metastring) : null;
  return (match?.[1] ?? match?.[2])?.trim() || undefined;
}

/**
 * 탭 이름이 있는 코드 블록이 둘 이상 이어지면 `div[data-code-tabs]` 하나로 감싼다. sanitize 뒤에 둔다.
 * 이름이 없는 코드나 다른 글이 끼면 묶음이 끊긴다. 같은 이름이 다시 나오면 새 묶음이 시작된다.
 */
export function rehypeGroupCodeTabs() {
  return (tree: Root) => groupTabs(tree);
}

function groupTabs(parent: Root | Element) {
  const grouped: RootContent[] = [];
  let run: Element[] = [];

  const closeRun = () => {
    if (run.length > 1) {
      grouped.push({ type: "element", tagName: "div", properties: { dataCodeTabs: true }, children: run });
    } else {
      grouped.push(...run);
    }
    run = [];
  };

  for (const child of parent.children as RootContent[]) {
    const name = child.type === "element" ? child.data?.codeTab : undefined;
    if (child.type === "element" && name) {
      if (run.some((block) => block.data?.codeTab === name)) closeRun();
      run.push(child);
      continue;
    }
    // 코드 블록 사이의 줄바꿈은 묶음을 끊지 않고, 묶음 안에서는 필요 없다.
    if (run.length > 0 && child.type === "text" && !child.value.trim()) continue;
    closeRun();
    if (child.type === "element") groupTabs(child);
    grouped.push(child);
  }
  closeRun();

  if (parent.type === "root") parent.children = grouped;
  else parent.children = grouped as ElementContent[];
}
