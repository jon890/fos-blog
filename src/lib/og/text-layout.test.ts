import { describe, expect, it } from "vitest";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og";
import { dropEmoji, layoutShareText, OG_PADDING, textRects, wrapText } from "./text-layout";

const META = ["데이터베이스", "2026년 12월 3일"];
const LONG_TITLE =
  "홈서버에서 돌리는 블로그의 커넥션 풀이 한밤중에 바닥난 원인을 스레드 덤프와 느린 쿼리 로그까지 하나씩 따라가며 확인한 뒤 풀 크기를 다시 정한 기록";

const titleLines = (title: string) => layoutShareText({ title, meta: META }).filter(({ role }) => role === "title");
const joined = (title: string) =>
  titleLines(title)
    .map(({ text }) => text)
    .join(" ");

describe("공유 이미지의 제목", () => {
  it("짧은 제목은 한 줄에 가장 크게 놓는다", () => {
    expect(titleLines("락")).toMatchObject([{ text: "락", size: 68 }]);
  });

  it.each([
    ["긴 한글 제목", "vLLM의 스케줄러 루프가 CPU에 묶이면 왜 GPU가 쉬는가"],
    ["아주 긴 한글 제목", LONG_TITLE],
    [
      "영어와 기호가 섞인 제목",
      "시니어 백엔드를 위한 Resilience 패턴 실전 가이드: Timeout, Retry, Circuit Breaker, Bulkhead, Backpressure",
    ],
  ])("%s은 두세 줄로 나뉘고 낱말이 빠지거나 잘리지 않는다", (_name, title) => {
    const { length } = titleLines(title);
    expect(length).toBeGreaterThanOrEqual(2);
    expect(length).toBeLessThanOrEqual(3);
    expect(joined(title)).toBe(title);
  });

  it("띄어쓰기 없이 긴 낱말은 글자 단위로 나누고 빠뜨리지 않는다", () => {
    const word = "org.springframework.transaction.annotation.Transactional.rollbackFor";
    expect(
      titleLines(word)
        .map(({ text }) => text)
        .join(""),
    ).toBe(word);
  });

  it.each([
    "락",
    LONG_TITLE,
    "가".repeat(500),
    "W".repeat(500),
    "org.springframework.transaction.annotation.Transactional",
  ])("어떤 길이의 제목도 여백 안에 있고 사이트 이름을 덮지 않는다 (%#)", (title) => {
    for (const rect of textRects(layoutShareText({ title, meta: META }))) {
      expect(rect.left).toBeGreaterThanOrEqual(OG_PADDING);
      expect(rect.right).toBeLessThanOrEqual(OG_WIDTH - OG_PADDING);
      expect(rect.bottom).toBeLessThanOrEqual(OG_HEIGHT - OG_PADDING);
      expect(rect.top).toBeGreaterThan(90);
    }
  });
});

describe("줄 나누기", () => {
  it("빈 글은 줄을 만들지 않는다", () => {
    expect(wrapText("  ", "serif", 60, 600)).toEqual([]);
  });

  it("글자 폭으로 재므로 좁은 글자는 한 줄에 더 많이 들어간다", () => {
    const narrow = wrapText("i".repeat(100), "sans", 40, 600)[0];
    const wide = wrapText("W".repeat(100), "sans", 40, 600)[0];
    expect(narrow.length).toBeGreaterThan(wide.length * 2);
  });
});

describe("이모지 빼기", () => {
  it("이모지만 빼고 글꼴에 있는 기호는 남긴다", () => {
    expect(dropEmoji("🚀 배포 → 운영 👨‍👩‍👧 1️⃣ ↔ ™")).toBe("배포 → 운영 1 ↔ ™");
  });
});
