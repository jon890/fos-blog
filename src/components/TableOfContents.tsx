"use client";

import { useEffect, useRef, useState } from "react";
import type { TocItem } from "@/lib/markdown";
import { cn } from "@/lib/utils";

interface TableOfContentsProps {
  toc: TocItem[];
}

export function TableOfContents({ toc }: TableOfContentsProps) {
  const [activeSlug, setActiveSlug] = useState<string>("");
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    // 화면 위쪽 20% 선을 지난 제목을 모두 모으고, 그중 마지막을 지금 읽는 절로 본다.
    // 위쪽 여백을 넓게 두어 화면 밖으로 지나간 제목도 교차 중으로 남긴다.
    const passed = new Set<string>();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) passed.add(entry.target.id);
          else passed.delete(entry.target.id);
        });
        setActiveSlug(toc.filter((item) => passed.has(item.slug)).at(-1)?.slug ?? "");
      },
      { rootMargin: "1000000px 0px -80% 0px" },
    );

    toc.forEach((item) => {
      const element = document.getElementById(item.slug);
      if (element) {
        observer.observe(element);
      }
    });

    return () => observer.disconnect();
  }, [toc]);

  // 목차가 화면보다 길면 지금 읽는 절이 보이도록 목차 안에서만 움직인다.
  useEffect(() => {
    const list = listRef.current;
    const active = list?.querySelector("[aria-current]");
    if (!list || !active) return;
    const { top, bottom } = list.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.top < top) list.scrollTop -= top - item.top;
    else if (item.bottom > bottom) list.scrollTop += item.bottom - bottom;
  }, [activeSlug]);

  if (toc.length === 0) return null;

  return (
    <nav
      aria-labelledby="toc-title"
      className="sticky top-[calc(var(--stuck-head)+24px)] flex max-h-[calc(100svh-var(--stuck-head)-68px)] flex-col text-[15.5px] leading-[1.5]"
    >
      <p id="toc-title" className="pb-3 font-semibold">
        목차
      </p>
      <ol ref={listRef} className="overflow-y-auto border-t-2 border-ink">
        {toc.map((item, index) => {
          const isActive = activeSlug === item.slug;
          return (
            <li key={`${item.slug}-${index}`} className="border-b border-line">
              <a
                href={`#${item.slug}`}
                aria-current={isActive ? "location" : undefined}
                className={cn(
                  "block py-2.5 -outline-offset-3",
                  item.level === 3 && "pl-4 text-[14.5px]",
                  isActive
                    ? "pl-3.5 font-semibold text-ink shadow-[inset_4px_0_var(--color-amber)]"
                    : "text-mut hover:text-ink",
                  isActive && item.level === 3 && "pl-[30px]",
                )}
              >
                {item.text}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
