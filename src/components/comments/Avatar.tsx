"use client";

import { TOPICS } from "@/lib/category-meta";

/** 흰 글자가 읽히는 주제 색을 함께 쓴다. */
const AVATAR_COLORS = Object.values(TOPICS).map(({ color }) => color);

function hashNickname(nickname: string): number {
  let h = 0;
  for (const ch of nickname) {
    h = (h * 31 + ch.charCodeAt(0)) | 0;
  }
  return Math.abs(h);
}

const SIZE_CLASS: Record<number, string> = {
  28: "h-7 w-7",
  36: "h-9 w-9",
};

export function Avatar({ nickname, size = 36 }: { nickname: string; size?: number }) {
  // charAt 은 이모지를 반으로 자른다. 전개 구문은 문자 단위로 나눈다.
  const initial = [...nickname.trim()][0]?.toUpperCase() ?? "?";
  const color = AVATAR_COLORS[hashNickname(nickname) % AVATAR_COLORS.length];
  const sizeClass = SIZE_CLASS[size] ?? "h-9 w-9";
  return (
    <div
      role="img"
      aria-label={`${nickname} 아바타`}
      style={{ backgroundColor: color }}
      className={`${sizeClass} flex items-center justify-center font-semibold text-on-field select-none`}
    >
      {initial}
    </div>
  );
}
