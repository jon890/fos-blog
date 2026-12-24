import { describe, expect, it } from "vitest";
import type { Element as HastElement, Properties } from "hast";
import {
  extractDescription,
  extractRawText,
  extractTitle,
  findChildText,
  findCodeProp,
  generateTableOfContents,
  getReadingTime,
  isPostIndexable,
  parseFrontMatter,
  stripLeadingH1,
} from "./markdown";

// ===== parseFrontMatter =====
describe("parseFrontMatter", () => {
  it("프론트매터가 없으면 빈 객체와 원본 콘텐츠를 반환한다", () => {
    const content = "# 제목\n\n본문 내용";
    const result = parseFrontMatter(content);
    expect(result.frontMatter).toEqual({});
    expect(result.content).toBe(content);
  });

  it("프론트매터 키-값을 파싱한다", () => {
    const content = `---
title: 테스트 제목
date: 2024-01-15
---

본문`;
    const { frontMatter, content: body } = parseFrontMatter(content);
    expect(frontMatter.title).toBe("테스트 제목");
    expect(frontMatter.date).toBe("2024-01-15");
    expect(body.trim()).toBe("본문");
  });

  it("큰따옴표로 감싸진 값에서 따옴표를 제거한다", () => {
    const content = `---
title: "따옴표 제목"
---
`;
    const { frontMatter } = parseFrontMatter(content);
    expect(frontMatter.title).toBe("따옴표 제목");
  });

  it("작은따옴표로 감싸진 값에서 따옴표를 제거한다", () => {
    const content = `---
title: '작은따옴표 제목'
---
`;
    const { frontMatter } = parseFrontMatter(content);
    expect(frontMatter.title).toBe("작은따옴표 제목");
  });

  it("배열 값을 파싱한다", () => {
    const content = `---
tags: [java, spring, backend]
---
`;
    const { frontMatter } = parseFrontMatter(content);
    expect(frontMatter.tags).toEqual(["java", "spring", "backend"]);
  });

  it("프론트매터를 제거한 나머지 콘텐츠를 반환한다", () => {
    const content = `---
title: 제목
---

# 본문 헤딩

본문 내용`;
    const { content: body } = parseFrontMatter(content);
    expect(body).not.toContain("---");
    expect(body).not.toContain("title:");
    expect(body).toContain("# 본문 헤딩");
  });
});

// ===== extractTitle =====
describe("extractTitle", () => {
  it("프론트매터 title을 우선적으로 반환한다", () => {
    const content = `---
title: 프론트매터 제목
---

# H1 제목`;
    expect(extractTitle(content)).toBe("프론트매터 제목");
  });

  it("프론트매터가 없으면 첫 번째 h1을 반환한다", () => {
    const content = "# 첫 번째 헤딩\n\n## 두 번째 헤딩";
    expect(extractTitle(content)).toBe("첫 번째 헤딩");
  });

  it("제목이 없으면 null을 반환한다", () => {
    const content = "본문만 있는 내용\n\n다음 단락";
    expect(extractTitle(content)).toBeNull();
  });

  it("h2만 있을 때 null을 반환한다", () => {
    const content = "## h2 헤딩";
    expect(extractTitle(content)).toBeNull();
  });
});

// ===== extractDescription =====
describe("extractDescription", () => {
  it("프론트매터 description을 반환한다", () => {
    const content = `---
description: 메타 설명
---

본문`;
    expect(extractDescription(content)).toBe("메타 설명");
  });

  it("헤더와 마크다운 문법을 제거하고 텍스트를 반환한다", () => {
    const content = "# 제목\n\n**굵은 글씨** 그리고 _이탤릭_ 텍스트";
    const result = extractDescription(content);
    expect(result).not.toContain("**");
    expect(result).not.toContain("_");
    expect(result).not.toContain("# 제목");
    expect(result).toContain("굵은 글씨");
  });

  it("링크 텍스트만 남기고 URL을 제거한다", () => {
    const content = "[링크 텍스트](https://example.com)";
    expect(extractDescription(content)).toBe("링크 텍스트");
  });

  it("maxLength를 초과하면 잘라서 ...을 붙인다", () => {
    const longText = "a ".repeat(200);
    const result = extractDescription(longText, 50);
    expect(result.endsWith("...")).toBe(true);
    expect(result.length).toBeLessThanOrEqual(53); // 50 + "..."
  });

  it("maxLength 이내면 ...을 붙이지 않는다", () => {
    const content = "짧은 내용";
    const result = extractDescription(content, 200);
    expect(result.endsWith("...")).toBe(false);
    expect(result).toBe("짧은 내용");
  });

  it("본문의 HTML 태그를 제거한다 (<br> / <details> 등)", () => {
    const content = "첫 줄<br>두 번째 줄 그리고<details>숨김</details> 끝";
    const result = extractDescription(content);
    expect(result).not.toContain("<");
    expect(result).not.toContain(">");
    expect(result).toContain("첫 줄");
    expect(result).toContain("끝");
  });

  it("frontmatter description 의 HTML 태그도 제거한다", () => {
    const content = `---
description: 한 줄<br>다음 줄
---

본문`;
    expect(extractDescription(content)).toBe("한 줄 다음 줄");
  });

  it("frontmatter description 의 마크다운 이스케이프(\\~)를 평문으로 되돌린다", () => {
    const content = `---
description: 진행기간 2026-01 \\~ 2026-03
---

본문`;
    expect(extractDescription(content)).toBe("진행기간 2026-01 ~ 2026-03");
  });

  it("본문(mainContent) 추출 경로에서도 마크다운 이스케이프의 backslash 를 제거한다", () => {
    // frontmatter description 이 없어 본문에서 첫 문단을 뽑는 경로
    const content = "진행기간 2026-01 \\~ 2026-03 \\*강조\\*";
    const result = extractDescription(content);
    expect(result).not.toContain("\\");
    expect(result).toContain("진행기간 2026-01");
    expect(result).toContain("강조");
  });

  it("링크가 있는 첫머리 인용 블록을 제외한다", () => {
    const content = `# 제목

> [이전 글](https://example.com)을 먼저 읽는다.
> 시리즈 탐색 안내다.
마커 없이 이어지는 안내다.

실제 글의 첫 문단이다.`;

    expect(extractDescription(content)).toBe("실제 글의 첫 문단이다.");
  });

  it("링크가 없는 첫머리 인용 블록은 내용만 남긴다", () => {
    const content = `> Remote Dictionary Server
> 원격 인메모리 저장소다.

다음 문단`;

    expect(extractDescription(content)).toBe(
      "Remote Dictionary Server 원격 인메모리 저장소다. 다음 문단",
    );
  });

  it("본문 중간 인용은 마커만 제거하고 남긴다", () => {
    const content = `첫 문단

> [참고 링크](https://example.com)이지만 본문 인용이다.`;

    expect(extractDescription(content)).toBe(
      "첫 문단 참고 링크이지만 본문 인용이다.",
    );
  });

  it("목록과 겹친 인용 마커를 반복해서 제거한다", () => {
    const content = `- 첫 항목
* 둘째 항목
1. 셋째 항목
- > 겹친 인용
  - **강조 목록**`;

    expect(extractDescription(content)).toBe(
      "첫 항목 둘째 항목 셋째 항목 겹친 인용 강조 목록",
    );
  });

  it("수평선, 표, 코드 펜스 블록을 제외한다", () => {
    const content = `첫 문단

---
| 열 | 값 |
\`\`\`ts
const hidden = true;
\`\`\`
마지막 문단`;

    expect(extractDescription(content)).toBe("첫 문단 마지막 문단");
  });

  it("Setext 헤더와 밑줄을 제외한다", () => {
    const content = `첫 Setext 제목
=================

둘째 Setext 제목
----------------

실제 산문`;

    expect(extractDescription(content)).toBe("실제 산문");
  });

  it("여러 줄 Setext 헤더의 모든 줄을 제외한다", () => {
    const content = `첫 제목 줄
둘째 제목 줄
---

본문`;

    expect(extractDescription(content)).toBe("본문");
  });

  it("4칸 들여쓰기와 탭 기반 코드 블록을 제외한다", () => {
    const content = `첫 문단

    const hidden = true;
	console.log(hidden);

마지막 문단`;

    expect(extractDescription(content)).toBe("첫 문단 마지막 문단");
  });

  it("문단에 이어지는 4칸 들여쓰기 산문은 유지한다", () => {
    expect(extractDescription("첫 문장\n    이어지는 문장")).toBe(
      "첫 문장 이어지는 문장",
    );
  });

  it("목록에 이어지는 4칸 들여쓰기 설명은 유지한다", () => {
    expect(extractDescription("- 첫 항목\n    이어지는 설명")).toBe(
      "첫 항목 이어지는 설명",
    );
  });

  it("선두 파이프가 없는 GFM 표 전체를 제외한다", () => {
    const content = `이름 | 값
--- | ---
숨김 | 첫째
숨김 | 둘째

실제 산문`;

    expect(extractDescription(content)).toBe("실제 산문");
  });

  it("닫히지 않은 코드 펜스는 문서 끝까지 제외한다", () => {
    const content = `첫 문단

~~~ts
숨겨진 코드
숨겨진 마지막 줄`;

    expect(extractDescription(content)).toBe("첫 문단");
  });

  it("이미지는 대체 텍스트까지 제거하고 링크는 텍스트만 남긴다", () => {
    const content =
      "![대체 텍스트](https://example.com/image.png) [링크 텍스트](https://example.com) 본문";

    expect(extractDescription(content)).toBe("링크 텍스트 본문");
  });

  it.each([
    [
      "한 줄에 모은 링크",
      "[← 이전 글: 캐시 기초](./01.md) | [다음 글: 캐시 무효화 →](./03.md) | [시리즈 목차](./README.md)",
    ],
    [
      "이름표가 링크 밖에 있는 줄",
      "**이전 글**: [캐시 기초](./01.md) · **다음 글**: [캐시 무효화](./03.md) · [시리즈 목차](./README.md)",
    ],
    [
      "여러 줄로 나눈 링크",
      "이전 글: [캐시 기초](./01.md)\n다음 글: [캐시 무효화](./03.md)\n[시리즈 목차](./README.md)",
    ],
    [
      "목록으로 쓴 링크",
      "- 이전 글: [캐시 기초](./01.md)\n- 다음 글: [캐시 무효화](./03.md)\n- [시리즈 목차](./README.md)",
    ],
    [
      "이전 글이 없는 첫 글",
      "이전 글: 없음 | 다음 글: [캐시 무효화](./03.md) | [시리즈 목차](./README.md)",
    ],
    [
      "괄호가 든 제목과 주소",
      "이전 글: [[Redis] 캐시 기초](./01_(기초).md) | [시리즈 목차](./README.md)",
    ],
  ])("이동 링크만 있는 줄을 제외한다: %s", (_, navigation) => {
    expect(
      extractDescription(`# 제목\n\n${navigation}\n\n실제 첫 문단이다.`),
    ).toBe("실제 첫 문단이다.");
  });

  it("이동 링크 줄이 없는 글의 요약은 그대로 둔다", () => {
    const content = "# 제목\n\n첫 문단이다.\n\n- 첫 항목\n- 둘째 항목";

    expect(extractDescription(content)).toBe("첫 문단이다. 첫 항목 둘째 항목");
  });

  it.each([
    [
      "[이전 글](./01.md)에서 다룬 캐시를 이어서 본다.",
      "이전 글에서 다룬 캐시를 이어서 본다.",
    ],
    [
      "이전 글 [캐시 기초](./01.md)를 먼저 읽는다.",
      "이전 글 캐시 기초를 먼저 읽는다.",
    ],
    ["이전 글과 다음 글의 순서를 정한다.", "이전 글과 다음 글의 순서를 정한다."],
    [
      "자세한 내용은\n[이전 글](./01.md)\n앞부분을 본다.",
      "자세한 내용은 이전 글 앞부분을 본다.",
    ],
    ["- [다음 글을 추천하는 방법](./03.md)", "다음 글을 추천하는 방법"],
    ["[Redis 문서](https://example.com)", "Redis 문서"],
  ])("문장과 일반 링크의 글자는 남긴다: %s", (content, expected) => {
    expect(extractDescription(content)).toBe(expected);
  });

  it("이동 링크 줄 뒤의 첫머리 인용에도 링크 유무 규칙을 적용한다", () => {
    const navigation = "[이전 글](./01.md) | [다음 글](./03.md)";

    expect(
      extractDescription(
        `${navigation}\n\n> [캐시 기초](./01.md)에서 이어진다.\n\n본문`,
      ),
    ).toBe("본문");
    expect(
      extractDescription(`${navigation}\n\n> 캐시의 정의다.\n\n본문`),
    ).toBe("캐시의 정의다. 본문");
  });

  it("이동 링크로 시작하는 첫머리 인용은 안내문까지 제외한다", () => {
    expect(
      extractDescription("> [이전 글](./01.md)\n> 시리즈 안내다.\n\n본문"),
    ).toBe("본문");
  });

  it("이동 링크 줄이 있어도 직접 적은 description을 쓴다", () => {
    expect(
      extractDescription(
        "---\ndescription: 직접 적은 설명\n---\n\n[이전 글](./01.md) | [다음 글](./03.md)\n\n본문",
      ),
    ).toBe("직접 적은 설명");
  });
});

// ===== getReadingTime =====
describe("getReadingTime", () => {
  it("200단어는 1분으로 계산한다", () => {
    const words = "word ".repeat(200).trim();
    expect(getReadingTime(words)).toBe(1);
  });

  it("201단어는 2분으로 올림한다", () => {
    const words = "word ".repeat(201).trim();
    expect(getReadingTime(words)).toBe(2);
  });

  it("400단어는 2분이다", () => {
    const words = "word ".repeat(400).trim();
    expect(getReadingTime(words)).toBe(2);
  });

  it("최소 1분을 반환한다 (빈 문자열도 포함)", () => {
    expect(getReadingTime("")).toBe(1);
    expect(getReadingTime("한 단어")).toBe(1);
  });
});

// ===== generateTableOfContents =====
describe("generateTableOfContents", () => {
  it("헤딩이 없으면 빈 배열을 반환한다", () => {
    expect(generateTableOfContents("본문만 있는 내용")).toEqual([]);
  });

  it("h1, h2, h3 레벨을 올바르게 파싱한다", () => {
    const content = `# H1 제목
## H2 제목
### H3 제목`;
    const toc = generateTableOfContents(content);
    expect(toc).toHaveLength(3);
    expect(toc[0]).toMatchObject({ level: 1, text: "H1 제목" });
    expect(toc[1]).toMatchObject({ level: 2, text: "H2 제목" });
    expect(toc[2]).toMatchObject({ level: 3, text: "H3 제목" });
  });

  it("slug를 소문자 kebab-case로 생성한다", () => {
    const content = "## Hello World";
    const [item] = generateTableOfContents(content);
    expect(item.slug).toBe("hello-world");
  });

  it("한글 헤딩의 slug를 생성한다", () => {
    const content = "## 한글 제목";
    const [item] = generateTableOfContents(content);
    expect(item.slug).toBeTruthy();
    expect(typeof item.slug).toBe("string");
  });

  it("중복 헤딩에 고유한 slug를 부여한다 (github-slugger 방식)", () => {
    const content = `## 같은 제목
## 같은 제목
## 같은 제목`;
    const toc = generateTableOfContents(content);
    const slugs = toc.map((item) => item.slug);
    expect(new Set(slugs).size).toBe(3); // 모두 고유해야 함
    expect(slugs[0]).toBe("같은-제목");
    expect(slugs[1]).toBe("같은-제목-1");
    expect(slugs[2]).toBe("같은-제목-2");
  });

  it("본문 텍스트 중간의 #은 헤딩으로 인식하지 않는다", () => {
    const content = "태그: #javascript #react\n## 진짜 헤딩";
    const toc = generateTableOfContents(content);
    expect(toc).toHaveLength(1);
    expect(toc[0].text).toBe("진짜 헤딩");
  });
});

describe("generateTableOfContents: 본문 제목과의 일치", () => {
  it("코드 블록 안의 # 주석은 목차에 넣지 않고 뒤 제목의 slug도 바꾸지 않는다", () => {
    const content = "```bash\n# 설치\n## 준비\n```\n\n## 설치\n\n## 준비";

    expect(generateTableOfContents(content)).toEqual([
      { level: 2, text: "설치", slug: "설치" },
      { level: 2, text: "준비", slug: "준비" },
    ]);
  });

  it("제목 안의 링크는 주소를 빼고 글자만 쓴다", () => {
    expect(
      generateTableOfContents("## 1. Look-Aside ([Cache-Aside](../cache-aside.md))"),
    ).toEqual([
      {
        level: 2,
        text: "1. Look-Aside (Cache-Aside)",
        slug: "1-look-aside-cache-aside",
      },
    ]);
  });
});

// ===== stripLeadingH1 =====
describe("stripLeadingH1", () => {
  it("returns content unchanged when no leading h1", () => {
    const input = "## Section\n본문...";
    expect(stripLeadingH1(input)).toBe(input);
  });

  it("removes leading h1 and following blank lines", () => {
    const input = "# Title\n\n본문 내용";
    expect(stripLeadingH1(input)).toBe("본문 내용");
  });

  it("removes leading blank lines + h1 + trailing blank lines", () => {
    const input = "\n\n# Title\n\n\n본문";
    expect(stripLeadingH1(input)).toBe("본문");
  });

  it("returns empty string unchanged", () => {
    expect(stripLeadingH1("")).toBe("");
  });

  it("preserves mid-document h1", () => {
    const input = "본문 첫 단락\n\n# Mid Heading\n\n본문 이어서";
    expect(stripLeadingH1(input)).toBe(input);
  });

  it("does not remove leading h2", () => {
    const input = "## Only Section\n본문";
    expect(stripLeadingH1(input)).toBe(input);
  });

  it("does not remove h1 without space after hash (e.g. #main)", () => {
    const input = "#main\n본문";
    expect(stripLeadingH1(input)).toBe(input);
  });
});

// ===== hast helpers (rehype-pretty-code integration) =====

function makeText(value: string): HastElement["children"][number] {
  return { type: "text", value };
}

function makeElement(
  tagName: string,
  properties: Properties = {},
  children: HastElement["children"] = [],
): HastElement {
  return {
    type: "element",
    tagName,
    properties,
    children,
  };
}

describe("extractRawText", () => {
  it("text node 의 value 를 그대로 반환", () => {
    expect(extractRawText(makeText("hello"))).toBe("hello");
  });

  it("nested element 의 모든 text 를 이어붙임", () => {
    const tree = makeElement("span", {}, [
      makeText("hello "),
      makeElement("em", {}, [makeText("world")]),
    ]);
    expect(extractRawText(tree)).toBe("hello world");
  });

  it("data-line 속성을 가진 element 끝에 \\n 삽입 (clipboard 라인 보존)", () => {
    const tree = makeElement("code", {}, [
      makeElement("span", { "data-line": "" }, [makeText("line 1")]),
      makeElement("span", { "data-line": "" }, [makeText("line 2")]),
    ]);
    expect(extractRawText(tree)).toBe("line 1\nline 2\n");
  });

  it("element type 도 아니고 text 도 아니면 빈 문자열", () => {
    expect(extractRawText({ type: "comment", value: "주석" } as never)).toBe("");
  });

  it("children 이 없는 element 는 빈 문자열", () => {
    expect(extractRawText(makeElement("div"))).toBe("");
  });
});

describe("findChildText", () => {
  it("지정 tagName 의 첫 element text 를 반환", () => {
    const tree = makeElement("figure", {}, [
      makeElement("figcaption", {}, [makeText("file.ts")]),
      makeElement("pre", {}, [makeText("code body")]),
    ]);
    expect(findChildText(tree, "figcaption")).toBe("file.ts");
  });

  it("nested 구조에서도 재귀 검색", () => {
    const tree = makeElement("figure", {}, [
      makeElement("div", {}, [
        makeElement("span", {}, [
          makeElement("figcaption", {}, [makeText("nested.ts")]),
        ]),
      ]),
    ]);
    expect(findChildText(tree, "figcaption")).toBe("nested.ts");
  });

  it("미존재 tagName 은 undefined", () => {
    const tree = makeElement("figure", {}, [
      makeElement("pre", {}, [makeText("body")]),
    ]);
    expect(findChildText(tree, "figcaption")).toBeUndefined();
  });

  it("element 가 children 없을 때 — 빈 문자열 반환 (text node 0개)", () => {
    const tree = makeElement("figure", {}, [makeElement("figcaption")]);
    expect(findChildText(tree, "figcaption")).toBe("");
  });
});

describe("findCodeProp", () => {
  it("첫 <code> element 의 data-* 속성 반환", () => {
    const tree = makeElement("figure", {}, [
      makeElement("pre", {}, [
        makeElement("code", { "data-language": "typescript" }, []),
      ]),
    ]);
    expect(findCodeProp(tree, "data-language")).toBe("typescript");
  });

  it("nested 위치의 <code> 도 검색", () => {
    const tree = makeElement("div", {}, [
      makeElement("section", {}, [
        makeElement("code", { "data-theme": "github-dark" }, []),
      ]),
    ]);
    expect(findCodeProp(tree, "data-theme")).toBe("github-dark");
  });

  it("<code> 미존재 시 undefined", () => {
    const tree = makeElement("figure", {}, [
      makeElement("pre", {}, [makeText("body")]),
    ]);
    expect(findCodeProp(tree, "data-language")).toBeUndefined();
  });

  it("<code> 의 properties 에 해당 prop 이 없으면 undefined", () => {
    const tree = makeElement("figure", {}, [
      makeElement("code", { className: ["language-ts"] }, []),
    ]);
    expect(findCodeProp(tree, "data-language")).toBeUndefined();
  });

  it("string 이 아닌 prop 값은 undefined (방어적 타입 가드)", () => {
    const tree = makeElement("figure", {}, [
      makeElement("code", { "data-line-numbers": true }, []),
    ]);
    expect(findCodeProp(tree, "data-line-numbers")).toBeUndefined();
  });
});

// ===== parseFrontMatter — boolean coercion =====
describe("parseFrontMatter — boolean coercion", () => {
  it("index: false 를 boolean false 로 변환", () => {
    const { frontMatter } = parseFrontMatter("---\nindex: false\n---\n본문");
    expect(frontMatter.index).toBe(false);
  });
  it("index: true 를 boolean true 로 변환", () => {
    const { frontMatter } = parseFrontMatter("---\nindex: true\n---\n본문");
    expect(frontMatter.index).toBe(true);
  });
  it("index 미지정 시 undefined", () => {
    const { frontMatter } = parseFrontMatter("---\ntitle: foo\n---\n본문");
    expect(frontMatter.index).toBeUndefined();
  });
  it("seriesOrder string 은 boolean coercion 영향 없음", () => {
    const { frontMatter } = parseFrontMatter("---\nseriesOrder: 2\n---\n본문");
    expect(frontMatter.seriesOrder).toBe("2");
  });
  it("허용 키 외 (title) 가 'false' 값을 가지면 string 으로 유지", () => {
    const { frontMatter } = parseFrontMatter("---\ntitle: false\n---\n본문");
    expect(frontMatter.title).toBe("false");
  });
  it("허용 키 외 (description) 가 'true' 값을 가지면 string 으로 유지", () => {
    const { frontMatter } = parseFrontMatter(
      "---\ndescription: true\n---\n본문",
    );
    expect(frontMatter.description).toBe("true");
  });
});

describe("isPostIndexable", () => {
  it.each([
    ["index: false 이면 색인에서 뺀다", "---\nindex: false\n---\n본문", false],
    ["index: true 이면 색인에 넣는다", "---\nindex: true\n---\n본문", true],
    ["index 가 없으면 색인에 넣는다", "---\ntitle: 제목\n---\n본문", true],
    ["index 값을 읽지 못하면 색인에 넣는다", "---\nindex: 아니오\n---\n본문", true],
  ])("%s", (_name, markdown, expected) => {
    expect(isPostIndexable(parseFrontMatter(markdown).frontMatter)).toBe(expected);
  });
});

describe("parseFrontMatter: 목록과 문자열 필드", () => {
  it("여러 줄로 쓴 tags와 categories를 목록으로 읽는다", () => {
    const { frontMatter } = parseFrontMatter(
      "---\ntags:\n  - java\n  - 'spring'\ncategories:\n- AI/RAG\ntitle: 제목\n---\n본문",
    );

    expect(frontMatter.tags).toEqual(["java", "spring"]);
    expect(frontMatter.categories).toEqual(["AI/RAG"]);
    expect(frontMatter.title).toBe("제목");
  });

  it("tags에 값 하나만 쓰면 항목 하나인 목록으로 읽는다", () => {
    expect(parseFrontMatter("---\ntags: java\n---\n본문").frontMatter.tags).toEqual([
      "java",
    ]);
  });

  it.each([
    ["대괄호 목록을 여러 줄로 나눈 경우", "tags: [a,\n  b]"],
    ["대괄호를 다음 줄에서 여는 경우", "tags:\n  [\n    a,\n    b,\n  ]"],
    ["항목 사이에 주석 줄이 있는 경우", "tags:\n  - a\n  # 주석\n  - b"],
    ["값 뒤에 주석이 있는 경우", "tags: [a, b] # 주석"],
  ])("tags를 빠짐없이 읽는다: %s", (_name, lines) => {
    const { frontMatter } = parseFrontMatter(
      `---\n${lines}\ntitle: 제목\n---\n본문`,
    );

    expect(frontMatter.tags).toEqual(["a", "b"]);
    expect(frontMatter.title).toBe("제목");
  });

  it("닫히지 않은 대괄호 목록은 비우고 다음 필드는 그대로 읽는다", () => {
    const { frontMatter } = parseFrontMatter(
      "---\ntags: [a,\ntitle: 제목\ncategories: [b]\n---\n본문",
    );

    expect(frontMatter.tags).toEqual([]);
    expect(frontMatter.title).toBe("제목");
    expect(frontMatter.categories).toEqual(["b"]);
  });

  it("대괄호로 시작하고 끝나는 제목과 요약은 문자열로 유지한다", () => {
    const content =
      '---\ntitle: "[Java] 정리 [1편]"\ndescription: [요약]\n---\n본문';

    expect(extractTitle(content)).toBe("[Java] 정리 [1편]");
    expect(extractDescription(content)).toBe("[요약]");
  });
});

describe("parseFrontMatter: 여러 줄 값과 따옴표", () => {
  const long = "가".repeat(250);

  it.each([
    ["콜론이 든 값", "description: Redis: 락을 거는 법", "Redis: 락을 거는 법"],
    ["중간에 따옴표가 든 값", 'description: Redis 의 "SETNX" 로 거는 락', 'Redis 의 "SETNX" 로 거는 락'],
    ["큰따옴표 안의 콜론과 이스케이프한 따옴표", 'description: "락: \\"SETNX\\" 로 건다"', '락: "SETNX" 로 건다'],
    ["작은따옴표 안에 겹쳐 쓴 작은따옴표", "description: 'Redis''s 락: 정리'", "Redis's 락: 정리"],
    ["큰따옴표 안의 마크다운 이스케이프", 'description: "1\\~2초"', "1~2초"],
    [">- 로 접은 값", "description: >-\n  첫 줄: 설명\n  둘째 줄", "첫 줄: 설명 둘째 줄"],
    ["| 로 쓴 값", "description: |\n  첫 줄\n\n  둘째 줄", "첫 줄 둘째 줄"],
    ["들여 써서 이어 쓴 값", "description: 첫 줄\n  둘째 줄", "첫 줄 둘째 줄"],
    ["다음 줄에서 시작한 따옴표 값", 'description:\n  "첫 줄: 설명\n  둘째 줄"', "첫 줄: 설명 둘째 줄"],
    ["200자를 넘는 값", `description: ${long}`, long],
  ])("요약을 깨뜨리거나 자르지 않고 다음 필드도 읽는다: %s", (_name, lines, expected) => {
    const content = `---\n${lines}\ntitle: 제목\n---\n본문`;
    const { frontMatter } = parseFrontMatter(content);

    expect(extractDescription(content)).toBe(expected);
    expect(Object.keys(frontMatter)).toEqual(["description", "title"]);
    expect(frontMatter.title).toBe("제목");
  });

  it("| 는 줄바꿈을 남기고 > 는 빈 줄만 줄바꿈으로 남긴다", () => {
    const lines = "\n  가\n  나\n\n  다\n";
    const read = (style: string) =>
      parseFrontMatter(`---\ndescription: ${style}${lines}---\n본문`).frontMatter.description;

    expect(read("|")).toBe("가\n나\n\n다");
    expect(read(">")).toBe("가 나\n다");
  });

  it("들여 쓴 다른 필드는 앞 값에 붙이지 않는다", () => {
    const { frontMatter } = parseFrontMatter(
      "---\ntitle: 제목\n  tags: [a]\n---\n본문",
    );

    expect(frontMatter).toEqual({ title: "제목", tags: ["a"] });
  });

  it("빈 frontmatter 뒤의 본문을 다음 구분선까지 삼키지 않는다", () => {
    expect(parseFrontMatter("---\n---\n\n본문\n\n---\n\n끝")).toEqual({
      frontMatter: {},
      content: "본문\n\n---\n\n끝",
    });
  });
});
