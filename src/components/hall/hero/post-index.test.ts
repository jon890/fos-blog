import { describe, expect, it } from "vitest";
import { createPosts } from "../test-support";
import { PostIndex, describePostIndex } from "./post-index";

describe("글로 만든 B+Tree", () => {
  it.each([
    [0, { depth: 1, leafCount: 1, pageCount: 1 }],
    [1, { depth: 1, leafCount: 1, pageCount: 1 }],
    [8, { depth: 1, leafCount: 1, pageCount: 1 }],
    [9, { depth: 2, leafCount: 2, pageCount: 3 }],
    [64, { depth: 2, leafCount: 8, pageCount: 9 }],
    [65, { depth: 3, leafCount: 9, pageCount: 12 }],
    [296, { depth: 3, leafCount: 37, pageCount: 43 }],
    [1000, { depth: 4, leafCount: 125, pageCount: 144 }],
  ])("글이 %i편이면 깊이와 페이지 수를 글 수로 계산한다", (count, shape) => {
    expect(describePostIndex(count)).toEqual(shape);
    expect(new PostIndex(createPosts(count)).shape).toEqual(shape);
  });

  it("고른 갈래를 따라 내려가면 언제나 그 글이 있는 리프에 닿는다", () => {
    const posts = createPosts(1000);
    const index = new PostIndex(posts);
    for (const post of posts) {
      const location = index.locate(post);
      expect(location?.branches).toHaveLength(3);
      const leaf = location?.branches.reduce((page, branch) => page * 8 + branch, 0);
      expect(leaf).toBe(location?.leaf);
      expect(index.leaves[location?.leaf ?? -1][location?.slot ?? -1]).toBe(post);
    }
  });

  it("받은 순서가 달라도 쓴 날짜와 주소로 같은 트리를 만든다", () => {
    const posts = createPosts(40).map((post) => ({ ...post, date: post.date.slice(0, 8) + "01" }));
    expect(new PostIndex([...posts].reverse()).leaves).toEqual(new PostIndex(posts).leaves);
  });
});
