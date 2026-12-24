import type { HeroPost } from "./types";

/** 한 페이지에 들어가는 칸 수 */
export const PAGE_CAPACITY = 8;

export interface PostIndexShape {
  /** 뿌리부터 리프까지의 페이지 수. 글 한 편을 찾을 때 읽는 페이지 수와 같다. */
  depth: number;
  leafCount: number;
  pageCount: number;
}

/** 글 수로 B+Tree 의 깊이와 페이지 수를 계산한다. 글이 없어도 빈 뿌리 페이지 한 장이 있다. */
export function describePostIndex(postCount: number): PostIndexShape {
  const leafCount = Math.max(1, Math.ceil(postCount / PAGE_CAPACITY));
  let depth = 1;
  let pageCount = leafCount;
  for (let pages = leafCount; pages > 1; depth++) {
    pages = Math.ceil(pages / PAGE_CAPACITY);
    pageCount += pages;
  }
  return { depth, leafCount, pageCount };
}

export interface PostLocation {
  leaf: number;
  /** 리프 페이지 안의 칸. 0 부터 센다. */
  slot: number;
  /** 뿌리부터 차례로 고른 갈래. 0 부터 센다. */
  branches: number[];
}

/** 쓴 날짜를 키로 글을 넣은 B+Tree. 같은 날짜는 주소 순서로 놓아 언제나 같은 모양이 된다. */
export class PostIndex {
  readonly shape: PostIndexShape;
  readonly leaves: readonly (readonly HeroPost[])[];
  private readonly position: ReadonlyMap<HeroPost, number>;

  constructor(posts: readonly HeroPost[]) {
    const sorted = [...posts].sort(
      (a, b) => compare(a.date, b.date) || compare(a.href, b.href),
    );
    this.shape = describePostIndex(sorted.length);
    this.leaves = Array.from({ length: this.shape.leafCount }, (_, leaf) =>
      sorted.slice(leaf * PAGE_CAPACITY, (leaf + 1) * PAGE_CAPACITY),
    );
    this.position = new Map(sorted.map((post, index) => [post, index]));
  }

  /** 리프 바로 위부터 뿌리까지 층마다 있는 페이지 수. 뿌리가 곧 리프면 빈 배열이다. */
  get internalLevels(): number[] {
    const levels: number[] = [];
    for (let pages = this.leaves.length; pages > 1; ) {
      pages = Math.ceil(pages / PAGE_CAPACITY);
      levels.push(pages);
    }
    return levels;
  }

  locate(post: HeroPost): PostLocation | null {
    const index = this.position.get(post);
    if (index === undefined) return null;
    const leaf = Math.floor(index / PAGE_CAPACITY);
    const branches: number[] = [];
    let page = leaf;
    for (let level = 1; level < this.shape.depth; level++) {
      branches.unshift(page % PAGE_CAPACITY);
      page = Math.floor(page / PAGE_CAPACITY);
    }
    return { leaf, slot: index % PAGE_CAPACITY, branches };
  }
}

function compare(a: string, b: string) {
  if (a === b) return 0;
  return a < b ? -1 : 1;
}
