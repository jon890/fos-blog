"use client";

import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { SITE } from "@/lib/site";
import RootError from "./error";
import type { ErrorScreenProps } from "./error-screen";

/** 루트 레이아웃까지 그려지지 못한 오류. 레이아웃을 대신하므로 html, 스타일, 테마를 직접 갖는다. */
export default function GlobalError({ retry }: ErrorScreenProps) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body>
        <title>{`화면을 불러오지 못했습니다 | ${SITE.name}`}</title>
        <ThemeProvider>
          <RootError retry={retry} />
        </ThemeProvider>
      </body>
    </html>
  );
}
