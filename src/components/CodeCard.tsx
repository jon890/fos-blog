"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

interface CodeCardProps {
  filename?: string;
  language?: string;
  /** 클립보드 복사용 원본 텍스트 */
  rawCode: string;
  children: React.ReactNode;
}

const COPY_TIMEOUT_MS = 2000;

export function CodeCard({ filename, language, rawCode, children }: CodeCardProps) {
  const [copied, setCopied] = React.useState(false);
  const resetTimerRef = React.useRef<ReturnType<typeof setTimeout>>(undefined);

  React.useEffect(() => () => clearTimeout(resetTimerRef.current), []);

  const handleCopy = React.useCallback(() => {
    navigator.clipboard.writeText(rawCode).then(
      () => {
        setCopied(true);
        // 앞선 복사의 타이머가 남아 있으면 새 표시를 일찍 지운다.
        clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(
          () => setCopied(false),
          COPY_TIMEOUT_MS,
        );
      },
      () => {
        // 복사 실패 — 사용자에게는 ARIA live region 으로 통지 (alert 금지)
        setCopied(false);
      },
    );
  }, [rawCode]);

  return (
    <figure className="code-card">
      <header className="code-card-head">
        {language && <span className="lang">{language}</span>}
        {filename && <span className="filename">{filename}</span>}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={handleCopy}
          aria-label={copied ? "복사됨" : "코드 복사"}
        >
          {copied ? <Check /> : <Copy />}
          {copied ? "복사됨" : "복사"}
        </Button>
        {/* copied 상태를 스크린리더에 통지 */}
        <span aria-live="polite" className="sr-only">
          {copied ? "코드가 클립보드에 복사되었습니다" : ""}
        </span>
      </header>
      {children}
    </figure>
  );
}
