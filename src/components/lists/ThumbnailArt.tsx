"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";

interface ThumbnailArtProps {
  src: string;
  sizes: string;
  /** 대표 그림을 받지 못했을 때 대신 보일 그림 */
  fallback: ReactNode;
}

/** 글의 대표 그림. 부모가 정한 칸을 채운다. */
export function ThumbnailArt({ src, sizes, fallback }: ThumbnailArtProps) {
  const [failed, setFailed] = useState(false);
  if (failed) return fallback;
  return <Image src={src} alt="" fill sizes={sizes} className="object-cover" onError={() => setFailed(true)} />;
}
