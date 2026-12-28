import type { Element, Root, RootContent } from "hast";
import { extractRawText } from "@/lib/markdown";

/** 이보다 짧은 글은 나누지 않는다. 공백을 뺀 글자 수이고, 정한 근거는 docs/pages/post-detail.md 의 "광고" 에 있다. */
export const MIN_ARTICLE_LENGTH = 2000;

/** 나눈 자리의 앞과 뒤에 남아야 하는 글자 수. 끝의 짧은 "참고" 절 앞에서 나누지 않게 한다. */
export const MIN_SIDE_LENGTH = 500;

const textLength = (node: Element) => extractRawText(node).replace(/\s/g, "").length;

const isH2 = (node: RootContent) => node.type === "element" && node.tagName === "h2";

/**
 * 본문을 길이의 절반에 가장 가까운 h2 앞에서 둘로 나눈다. 나눌 자리가 없으면 null 이다.
 * 맨 바깥의 h2 만 보므로 코드, 표, 인용, 목록 안은 나누지 않는다. 첫 h2 는 후보에서 뺀다.
 */
export function splitAtMiddleHeading(tree: Root): [Root, Root] | null {
  const headings: { index: number; before: number }[] = [];
  let total = 0;
  tree.children.forEach((node, index) => {
    if (isH2(node)) headings.push({ index, before: total });
    if (node.type === "element") total += textLength(node);
  });
  if (total < MIN_ARTICLE_LENGTH) return null;

  const distance = ({ before }: { before: number }) => Math.abs(before - total / 2);
  const [middle] = headings
    .slice(1)
    .filter(({ before }) => before >= MIN_SIDE_LENGTH && total - before >= MIN_SIDE_LENGTH)
    .sort((a, b) => distance(a) - distance(b));
  if (!middle) return null;

  return [
    { ...tree, children: tree.children.slice(0, middle.index) },
    { ...tree, children: tree.children.slice(middle.index) },
  ];
}
