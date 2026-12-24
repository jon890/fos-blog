"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ReactNode } from "react";

/**
 * 고른 적이 없으면 기기 설정을 따르고, 고르면 localStorage 의 `theme` 에 기억한다.
 * next-themes 가 본문보다 먼저 실행하는 스크립트로 html 에 클래스를 붙여 첫 화면이 깜빡이지 않는다.
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  return (
    <NextThemesProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {children}
    </NextThemesProvider>
  );
}
