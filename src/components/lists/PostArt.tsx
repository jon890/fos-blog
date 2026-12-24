"use client";

import Image from "next/image";
import { useState } from "react";

import { CoverArt } from "@/components/hall/CoverArt";
import { getTopic } from "@/lib/category-meta";

interface PostArtProps {
  path: string;
  title: string;
  thumbnailUrl?: string | null;
}

/** PostRow 의 그림 자리를 채운다. 대표 그림이 있으면 그것을, 없거나 깨졌으면 제목에 맞춰 그린 그림을 보인다. */
export function PostArt({ path, title, thumbnailUrl }: PostArtProps) {
  const [broken, setBroken] = useState(false);

  if (thumbnailUrl && !broken) {
    return (
      <Image
        src={thumbnailUrl}
        alt=""
        fill
        sizes="(max-width: 600px) 104px, 184px"
        className="object-cover"
        onError={() => setBroken(true)}
      />
    );
  }
  const { color, scene } = getTopic(path);
  return <CoverArt title={title} path={path} background={color} topicScene={scene} className="aspect-auto size-full" />;
}
