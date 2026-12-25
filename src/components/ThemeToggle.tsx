"use client";

import { Sun } from "lucide-react";
import { useTheme } from "next-themes";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="-mx-2 noscript:hidden flex min-h-11 items-center px-2"
      aria-label="밝은 테마와 어두운 테마 바꾸기"
    >
      <Sun aria-hidden className="size-[19px]" />
    </button>
  );
}
