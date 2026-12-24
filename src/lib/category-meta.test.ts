import { describe, it, expect } from "vitest";
import { getTopic, topicKeyOf } from "./category-meta";

describe("주제 찾기", () => {
  it.each([
    ["database", "데이터베이스"],
    ["database/opensearch", "데이터베이스"],
    ["AI", "AI"],
    ["ai/rag", "AI"],
    ["mlops", "모델 서빙"],
  ])("폴더 %s 는 주제 %s 다(주소가 소문자여도 같다)", (folder, name) => {
    expect(getTopic(folder).name).toBe(name);
  });

  it.each(["network", "etc", "", "constructor"])("표에 없는 폴더 '%s' 는 그 밖의 글로 묶는다", (folder) => {
    expect(topicKeyOf(folder)).toBe("etc");
    expect(getTopic(folder).name).toBe("그 밖의 글");
  });
});
