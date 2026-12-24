import { describe, expect, it } from "vitest";
import {
  computeFolderPaths,
  decodePathSegment,
  normalizeCategoryPathSegments,
} from "./path-utils";

describe("normalizeCategoryPathSegments", () => {
  it("대문자 세그먼트를 소문자로 바꾼다", () => {
    expect(normalizeCategoryPathSegments(["AI"])).toEqual(["ai"]);
  });

  it("이미 소문자인 세그먼트는 그대로 둔다", () => {
    expect(normalizeCategoryPathSegments(["backend"])).toEqual(["backend"]);
  });

  it("여러 단계 경로의 모든 세그먼트를 처리한다", () => {
    expect(normalizeCategoryPathSegments(["AI", "RAG"])).toEqual([
      "ai",
      "rag",
    ]);
  });

  it("빈 배열을 처리한다", () => {
    expect(normalizeCategoryPathSegments([])).toEqual([]);
  });
});

describe("computeFolderPaths", () => {
  it("post 경로에서 중복 없는 중간 폴더 경로를 정렬해 반환한다", () => {
    expect(
      computeFolderPaths(["AI/RAG/intro.md", "AI/basics.md"]),
    ).toEqual([["AI"], ["AI", "RAG"]]);
  });
});

describe("decodePathSegment", () => {
  it("인코딩된 한글과 기호를 복원한다", () => {
    expect(decodePathSegment(encodeURIComponent("자바 100%"))).toBe("자바 100%");
  });

  it("디코딩할 수 없는 값은 오류를 던지지 않고 그대로 돌려준다", () => {
    expect(decodePathSegment("100%")).toBe("100%");
  });
});
