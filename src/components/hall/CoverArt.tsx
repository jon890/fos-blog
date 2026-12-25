"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { useCoverCanvas } from "./browser/useCoverCanvas";
import type { CoverSubject } from "./cover/draw-cover";

interface CoverArtProps extends CoverSubject {
  /** 그림 칸의 크기. 정하지 않으면 폭을 채우고 1.75:1 로 놓는다. */
  className?: string;
}

/** 대표 그림이 없는 글의 그림. 내용은 옆의 제목이 전하므로 보조 기기에는 숨긴다. */
export function CoverArt({ className, ...subject }: CoverArtProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useCoverCanvas({ canvasRef, ...subject });

  return (
    <div
      aria-hidden="true"
      className={cn("relative aspect-[1.75] w-full overflow-hidden", className)}
      style={{ backgroundColor: subject.background }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
    </div>
  );
}
