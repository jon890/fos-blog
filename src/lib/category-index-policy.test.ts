import { describe, expect, it } from "vitest";
import {
  CATEGORY_INDEX_MIN_DIRECT_POSTS,
  CATEGORY_INDEX_MIN_README_BYTES,
  isCategoryIndexable,
} from "./category-index-policy";

describe("isCategoryIndexable", () => {
  const hidden = "---\nindex: false\n---\n\n본문이다.";

  it.each([
    ["모든 글이 색인에서 빠졌으면", [hidden, hidden], false],
    ["글이 하나도 없으면", [], false],
    ["색인하는 글이 한 편이라도 있으면", [hidden, "본문이다."], true],
  ])("%s README 와 글 수가 임계 이상이어도 그에 맞게 정한다", (_name, postContents, indexable) => {
    expect(
      isCategoryIndexable({
        readmeLength: CATEGORY_INDEX_MIN_README_BYTES,
        directPostCount: CATEGORY_INDEX_MIN_DIRECT_POSTS,
        postContents,
      }),
    ).toBe(indexable);
  });

  it("README가 임계 이상이면 직속 글이 없어도 색인한다", () => {
    expect(
      isCategoryIndexable({
        readmeLength: CATEGORY_INDEX_MIN_README_BYTES,
        directPostCount: 0,
        postContents: ["본문이다."],
      }),
    ).toBe(true);
  });

  it("직속 글이 임계 이상이면 README가 없어도 색인한다", () => {
    expect(
      isCategoryIndexable({
        readmeLength: 0,
        directPostCount: CATEGORY_INDEX_MIN_DIRECT_POSTS,
        postContents: ["본문이다."],
      }),
    ).toBe(true);
  });

  it("두 기준이 모두 임계 미만이면 색인하지 않는다", () => {
    expect(
      isCategoryIndexable({
        readmeLength: CATEGORY_INDEX_MIN_README_BYTES - 1,
        directPostCount: CATEGORY_INDEX_MIN_DIRECT_POSTS - 1,
        postContents: ["본문이다."],
      }),
    ).toBe(false);
  });

  it("임계 직전과 임계값을 구분한다", () => {
    expect(
      isCategoryIndexable({
        readmeLength: CATEGORY_INDEX_MIN_README_BYTES - 1,
        directPostCount: CATEGORY_INDEX_MIN_DIRECT_POSTS - 1,
        postContents: ["본문이다."],
      }),
    ).toBe(false);
    expect(
      isCategoryIndexable({
        readmeLength: CATEGORY_INDEX_MIN_README_BYTES,
        directPostCount: CATEGORY_INDEX_MIN_DIRECT_POSTS - 1,
        postContents: ["본문이다."],
      }),
    ).toBe(true);
    expect(
      isCategoryIndexable({
        readmeLength: CATEGORY_INDEX_MIN_README_BYTES - 1,
        directPostCount: CATEGORY_INDEX_MIN_DIRECT_POSTS,
        postContents: ["본문이다."],
      }),
    ).toBe(true);
  });
});
