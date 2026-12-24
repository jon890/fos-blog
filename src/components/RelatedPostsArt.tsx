"use client";

import Image from "next/image";
import { useState } from "react";
import { CoverArt } from "./hall/CoverArt";
import type { CoverSubject } from "./hall/cover/draw-cover";

interface RelatedPostsArtProps extends CoverSubject {
  thumbnailUrl?: string | null;
}

/** 이어서 읽기의 그림. 대표 그림이 없거나 불러오지 못하면 그린 그림을 보인다. */
export function RelatedPostsArt({ thumbnailUrl, ...subject }: RelatedPostsArtProps) {
  const [failed, setFailed] = useState(false);

  if (!thumbnailUrl || failed) return <CoverArt {...subject} className="aspect-auto h-full" />;
  return (
    <Image src={thumbnailUrl} alt="" fill sizes="184px" className="object-cover" onError={() => setFailed(true)} />
  );
}
