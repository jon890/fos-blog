import { isContentIndexable } from "@/lib/markdown";

// 얇은 카테고리와 태그를 색인에서 빼는 기준이다. sitemap, 카테고리 페이지, 태그 페이지가 함께 쓴다.
// 정책의 이유는 docs/pages/category-detail.md 의 "얇은 카테고리" 참고.

// 렌더링한 본문 길이는 sitemap 을 만들 때 알 수 없어, 그 길이에 거의 비례하는 README 크기로 대신한다.
// 렌더링한 본문이 500자 미만인 페이지를 얇다고 보고, 그 페이지들과 맞는 값 가운데 경계 사례를 덜 제외하는 낮은 값을 골랐다.
export const CATEGORY_INDEX_MIN_README_BYTES = 800;

// README가 짧어도 목록 자체의 탐색 가치를 인정하는 직속 글 임계다.
export const CATEGORY_INDEX_MIN_DIRECT_POSTS = 5;

interface CategoryIndexPolicyInput {
  readmeLength: number;
  directPostCount: number;
  /** 화면이 보여 주는 모든 글의 원문. 하위 폴더의 글과 다른 폴더에서 온 글을 포함한다 */
  postContents: (string | null)[];
}

export function isCategoryIndexable({
  readmeLength,
  directPostCount,
  postContents,
}: CategoryIndexPolicyInput): boolean {
  const hasEnoughContent =
    readmeLength >= CATEGORY_INDEX_MIN_README_BYTES ||
    directPostCount >= CATEGORY_INDEX_MIN_DIRECT_POSTS;
  // 색인하는 글이 하나도 없으면 목록이 길어도 검색으로 들어온 사람에게 보여 줄 글이 없다.
  return hasEnoughContent && postContents.some(isContentIndexable);
}

/** 태그 화면은 글 목록뿐이라, 카테고리에서 목록만으로 색인하는 직속 글 기준을 그대로 쓴다. */
export function isTagIndexable(postCount: number): boolean {
  return postCount >= CATEGORY_INDEX_MIN_DIRECT_POSTS;
}
