"use client";

import { useEffect } from "react";

/** 주소창에 입력하는 동안처럼 브라우저가 화면을 미리 그려 두는 상태. 크롬에만 있어 TypeScript 의 DOM 타입에는 없다. */
type PrerenderableDocument = Document & { prerendering?: boolean };

function reportVisit(pathname: string): void {
  // 알리지 못해도 글 읽기에는 영향이 없으므로 응답과 실패를 모두 무시한다.
  fetch("/api/visit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pathname }),
    // 알리는 중에 다른 화면으로 떠나도 요청이 끊기지 않는다.
    keepalive: true,
  }).catch(() => {});
}

/**
 * 화면이 실제로 열리면 방문을 서버에 알린다. 화면에는 아무것도 그리지 않는다.
 * Next 가 링크를 보고 미리 읽은 화면은 열기 전까지 마운트되지 않아 알리지 않는다.
 */
export function VisitReporter({ pathname }: { pathname: string }) {
  useEffect(() => {
    if (!(document as PrerenderableDocument).prerendering) {
      reportVisit(pathname);
      return;
    }

    const report = () => reportVisit(pathname);
    document.addEventListener("prerenderingchange", report, { once: true });
    return () => document.removeEventListener("prerenderingchange", report);
  }, [pathname]);

  return null;
}
