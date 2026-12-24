"use client";

import { useRef, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { useCoverCanvas } from "./browser/useCoverCanvas";
import type { CoverSubject } from "./cover/draw-cover";

/** 머리 메뉴의 글자가 그림에 묻히지 않도록 비우는 높이 */
const DEFAULT_TOP_INSET = 72;

interface ArticleHeaderArtProps extends CoverSubject {
  /** 제목과 날짜. 그림은 이 글이 놓인 자리를 재서 피한다. */
  children: ReactNode;
  topInset?: number;
  className?: string;
  /** 글이 놓이는 칸. 화면의 좌우 여백을 바꿀 때 쓴다. */
  contentClassName?: string;
}

/**
 * 글 머리의 바탕과 그림.
 * 900px 보다 넓으면 글을 왼쪽 56% 안에 두고 그림을 옆에, 좁으면 글 위에 그림 자리를 비워 둔다.
 * 자리는 CSS 로만 잡으므로 그림을 그리기 전과 뒤에 화면이 밀리지 않는다.
 */
export function ArticleHeaderArt({
  children,
  topInset = DEFAULT_TOP_INSET,
  className,
  contentClassName,
  ...subject
}: ArticleHeaderArtProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  useCoverCanvas({ canvasRef, textRef, topInset, ...subject });

  return (
    <header
      className={cn("@container relative overflow-hidden text-white", className)}
      style={{ backgroundColor: subject.background, "--hall-top-inset": `${topInset}px` } as CSSProperties}
    >
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 size-full" />
      <div
        className={cn(
          "relative mx-auto flex min-h-[520px] w-full max-w-[1328px] flex-col justify-end px-5 pb-[52px]",
          "pt-[calc(var(--hall-top-inset)+214px)] min-[601px]:px-8 min-[1101px]:px-16",
          "@min-[900px]:min-h-[480px] @min-[900px]:pt-[130px]",
          contentClassName,
        )}
      >
        <div ref={textRef} className="@min-[900px]:max-w-[56%]">
          {children}
        </div>
      </div>
    </header>
  );
}
