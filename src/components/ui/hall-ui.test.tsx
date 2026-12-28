// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

import { Button } from "./button";
import { FieldSection } from "./field-section";
import { monthKeyOf, PostDate } from "./post-date";
import { MonthTitle, PostLine } from "./post-line";
import { PostMeta } from "./post-meta";
import { PostRow } from "./post-row";
import { SearchField } from "./search-field";
import { SectionTitle } from "./section-title";

afterEach(cleanup);

// UTC 로는 11월 30일이고 한국 시간으로는 12월 1일이다.
const MONTH_EDGE = "2026-11-30T15:30:00.000Z";

describe("날짜", () => {
  it("한국 시간으로 연월일을 읽는다", () => {
    render(<PostDate value={MONTH_EDGE} />);
    const time = screen.getByText("2026년 12월 1일");
    expect(time.getAttribute("datetime")).toBe("2026-12-01");
  });

  it("달이 바뀌는 시각의 글을 한국 시간의 달로 묶는다", () => {
    expect(monthKeyOf(MONTH_EDGE)).toBe("2026-12");
  });

  it("날짜가 없거나 잘못되면 아무것도 그리지 않는다", () => {
    const { container } = render(
      <>
        <PostDate value={null} />
        <PostDate value="날짜 아님" />
      </>,
    );
    expect(container.innerHTML).toBe("");
    expect(monthKeyOf(null)).toBe("");
  });
});

describe("구역 제목", () => {
  it("화면 제목만 h1 이고 나머지는 h2 다", () => {
    render(
      <>
        <SectionTitle size="page">최신 글</SectionTitle>
        <SectionTitle>새로 쓴 글</SectionTitle>
        <SectionTitle size="aside">많이 읽는 글</SectionTitle>
      </>,
    );
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual(["최신 글"]);
    expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(2);
  });
});

describe("달 제목과 한 줄 목록", () => {
  it("달 제목은 앞의 0 을 떼고 편수를 함께 보인다", () => {
    render(<MonthTitle month="2026-03" count={12} />);
    expect(screen.getByRole("heading", { name: "2026년 3월" })).toBeTruthy();
    expect(screen.getByText("12편")).toBeTruthy();
  });

  it("한 줄 전체가 글로 가는 링크이고 날짜, 제목, 주제 이름을 보인다", () => {
    render(<PostLine href="/posts/java/a.md" title="가비지 컬렉션" date={MONTH_EDGE} label="Java" />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/posts/java/a.md");
    expect(link.textContent).toBe("1일가비지 컬렉션Java");
  });

  it("새 글이면 제목 뒤에 한 칸 띄운 배지를 붙여 제목과 이어 읽어도 자연스럽다", () => {
    render(<PostLine href="/a" title="가비지 컬렉션" date={MONTH_EDGE} isNew />);
    expect(screen.getByRole("link").textContent).toBe("1일가비지 컬렉션\u00a0새 글");
  });

  it("첫 칸을 넘기면 날짜 대신 그 값을 보인다", () => {
    render(<PostLine href="/a" title="첫 편" lead="1" />);
    expect(screen.getByRole("link").textContent).toBe("1첫 편");
  });
});

describe("글 정보 줄", () => {
  it("읽은 수를 넘기지 않으면 보이지 않고, 0 이면 보인다", () => {
    const { rerender } = render(<PostMeta category="java" date={MONTH_EDGE} />);
    expect(screen.queryByText(/번 읽음/)).toBeNull();
    rerender(<PostMeta category="java" date={MONTH_EDGE} views={0} />);
    expect(screen.getByText("0번 읽음")).toBeTruthy();
    rerender(<PostMeta category="java" date={MONTH_EDGE} views={1234} />);
    expect(screen.getByText("1,234번 읽음")).toBeTruthy();
  });

  it("새 글일 때만 맨 앞에 배지를 보이고, 색 바탕 위에서는 흰 바탕을 쓴다", () => {
    const { container, rerender } = render(<PostMeta category="java" date={MONTH_EDGE} />);
    expect(screen.queryByText("새 글")).toBeNull();
    rerender(<PostMeta category="java" date={MONTH_EDGE} isNew />);
    expect(container.querySelector("p")?.firstElementChild?.textContent).toBe("새 글");
    expect(screen.getByText("새 글").className).toMatch(/bg-link text-bg/);
    rerender(<PostMeta category="java" date={MONTH_EDGE} isNew tone="field" />);
    expect(screen.getByText("새 글").className).toMatch(/bg-on-field text-label-ink/);
  });

  it("고친 날이 쓴 날과 다르면 작성일 뒤에 수정일을 보인다", () => {
    const { container } = render(
      <PostMeta category="java" date="2026-04-01T03:00:00.000Z" updated="2026-12-28T03:00:00.000Z" />,
    );
    const dates = [...container.querySelectorAll("time")].map((time) => time.parentElement?.textContent);
    expect(dates.at(-1)).toBe("2026년 12월 28일 수정");
    expect(container.textContent).toMatch(/2026년 4월 1일.*2026년 12월 28일 수정/);
  });

  // UTC 로는 4월 1일과 2일이지만 한국 시간으로는 같은 2일이다.
  it.each([
    ["한국 시간으로 같은 날 고쳤으면", "2026-04-02T10:00:00.000Z"],
    ["수정일을 모르면", null],
    ["수정일을 넘기지 않으면", undefined],
  ])("%s 작성일만 보인다", (_name, updated) => {
    const { container } = render(<PostMeta category="java" date="2026-04-01T15:30:00.000Z" updated={updated} />);
    expect([...container.querySelectorAll("time")].map((time) => time.textContent)).toEqual(["2026년 4월 2일"]);
    expect(container.textContent).not.toContain("수정");
  });

  it("색 바탕 위에서는 흐린 글자색을 쓰지 않는다", () => {
    const { container } = render(<PostMeta tone="field" category="java" date={MONTH_EDGE} />);
    expect(container.innerHTML).toContain("text-on-field");
    expect(container.innerHTML).not.toMatch(/text-(mut|ink|on-field-)/);
  });
});

describe("그림이 있는 글 행", () => {
  it("요약이 없으면 빈 문단을 만들지 않는다", () => {
    const { container } = render(<PostRow href="/a" title="제목" description="" art={<svg />} />);
    expect(container.querySelector("p")).toBeNull();
    expect(container.querySelector("svg")).toBeTruthy();
  });
});

describe("찾기 입력칸", () => {
  it("화면 읽기 도구가 이름으로 찾을 수 있고 입력 속성을 그대로 넘긴다", () => {
    render(<SearchField label="글 찾기" name="q" placeholder="제목으로 찾기" />);
    const input = screen.getByRole("searchbox", { name: "글 찾기" });
    expect(input.getAttribute("name")).toBe("q");
    expect(input.getAttribute("placeholder")).toBe("제목으로 찾기");
    // 입력칸이 지운 포커스 테두리를 바깥 틀이 대신 보인다
    expect(input.closest("label")?.className).toContain("has-[:focus-visible]:outline-3");
  });
});

describe("화면 맨 위의 색 바탕", () => {
  it("주제 색을 넘겼을 때만 주제 바탕으로 표시한다", () => {
    const { container } = render(
      <>
        <FieldSection />
        <FieldSection color="#bf4b28" />
      </>,
    );
    const grounds = [...container.querySelectorAll("[data-head=over]")].map((e) => e.getAttribute("data-ground"));
    expect(grounds).toEqual([null, "topic"]);
  });
});

describe("단추", () => {
  it("색 바탕용 단추는 흰 테두리와 흰 글자를 쓴다", () => {
    render(<Button variant="field">글 읽기</Button>);
    expect(screen.getByRole("button", { name: "글 읽기" }).className).toMatch(/border-on-field text-on-field/);
  });
});

describe("공통 조각의 모양 규칙", () => {
  const dir = join(process.cwd(), "src/components/ui");
  const files = readdirSync(dir).filter((name) => name.endsWith(".tsx") && !name.includes(".test."));

  it.each(files)("%s 는 둥근 모서리, 그라데이션, 흐림을 쓰지 않는다", (name) => {
    expect(readFileSync(join(dir, name), "utf8")).not.toMatch(/\b(rounded|bg-gradient|bg-linear|backdrop-blur|blur-)/);
  });
});
