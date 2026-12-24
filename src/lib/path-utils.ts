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

export function seriesHref(name: string): string {
  return `/series/${encodeURIComponent(name)}`;
}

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
