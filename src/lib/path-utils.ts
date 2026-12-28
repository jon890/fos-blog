/**
 * URL 세그먼트를 복원한다. `100%` 처럼 디코딩할 수 없는 값은 그대로 돌려준다.
 */
export function decodePathSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

function encodePath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

export function postHref(path: string): string {
  return `/posts/${encodePath(path)}`;
}

/** 폴더 화면의 주소. canonical 과 같은 소문자다. */
export function folderHref(folderPath: string): string {
  return `/category/${encodePath(folderPath.toLowerCase())}`;
}

/** 태그의 대표 표기. 동기화가 저장하는 값, 조회, 태그 화면의 주소와 canonical 이 함께 쓴다. */
export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase();
}

export function tagHref(tag: string): string {
  return `/tag/${encodeURIComponent(normalizeTag(tag))}`;
}

export function seriesHref(name: string): string {
  return `/series/${encodeURIComponent(name)}`;
}

/**
 * 카테고리 URL 의 대표 표기인 소문자로 바꾼다. sitemap 과 canonical 이 함께 쓴다.
 * 이유는 docs/pages/category-detail.md 의 "대표 URL" 참고.
 */
export function normalizeCategoryPathSegments(segments: string[]): string[] {
  return segments.map((segment) => segment.toLowerCase());
}

/**
 * post 경로 목록에서 중간 폴더 경로 집합을 계산한다.
 * 예: ["AI/RAG/intro.md", "AI/basics.md"] → [["AI"], ["AI", "RAG"]]
 */
export function computeFolderPaths(postPaths: string[]): string[][] {
  const folderPathSet = new Set<string>();
  for (const p of postPaths) {
    const parts = p.split("/");
    for (let i = 1; i < parts.length; i++) {
      folderPathSet.add(parts.slice(0, i).join("/"));
    }
  }
  return Array.from(folderPathSet)
    .sort()
    .map((p) => p.split("/"));
}
