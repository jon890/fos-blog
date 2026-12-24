"use client";

import { useEffect, useRef, useState } from "react";
import { List } from "lucide-react";
import type { TocItem } from "@/lib/markdown";
import { Button } from "./ui/button";
import { trapTabFocus } from "./lightbox/trap-tab-focus";

const Z_FAB_LAYER = "z-40";
const Z_SHEET = "z-50";

interface MobileTocButtonProps {
  toc: TocItem[];
}

export function MobileTocButton({ toc }: MobileTocButtonProps) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const dismiss = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.querySelector("a")?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      trapTabFocus(e, dialogRef.current);
      if (e.key === "Escape") dismiss();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (toc.length === 0) return null;

  return (
    <div className="hidden narrow:block">
      {/* 자바스크립트를 끄면 열 수 없으므로 숨긴다 */}
      <Button
        ref={buttonRef}
        size="icon-lg"
        onClick={() => setOpen(true)}
        className={`fixed right-5 bottom-5 ${Z_FAB_LAYER} border-on-field [@media(scripting:none)]:hidden`}
        aria-label="목차 열기"
      >
        <List className="size-5" />
      </Button>

      {open && (
        <div className={`fixed inset-0 ${Z_FAB_LAYER} bg-black/50`} onClick={dismiss} aria-hidden />
      )}

      {open && (
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label="목차"
          className={`fixed inset-x-0 bottom-0 ${Z_SHEET} flex max-h-[70vh] flex-col border-t border-line bg-bg px-[var(--pad)] pt-5 text-[16px] leading-[1.5]`}
        >
          <p className="pb-3 font-semibold">목차</p>
          <ol className="overflow-y-auto border-t-2 border-ink pb-8">
            {toc.map((item, index) => (
              <li key={`${item.slug}-${index}`} className="border-b border-line">
                <a
                  href={`#${item.slug}`}
                  onClick={() => setOpen(false)}
                  className={`block py-3 text-mut -outline-offset-3 hover:text-ink ${item.level === 3 ? "pl-4 text-[15px]" : ""}`}
                >
                  {item.text}
                </a>
              </li>
            ))}
          </ol>
        </div>
      )}
    </div>
  );
}
