"use client";

import Image from "next/image";
import { useContext, useRef } from "react";
import { LightboxContext } from "./LightboxProvider";

// next.config.ts 의 images.remotePatterns 와 같아야 한다.
// 목록에 없는 주소를 최적화 경로로 보내면 400 이 나와 이미지가 깨진다.
const OPTIMIZED_HOSTS = new Set([
  "raw.githubusercontent.com",
  "github.com",
  "avatars.githubusercontent.com",
]);

function isUnoptimizable(src: string): boolean {
  if (!URL.canParse(src)) return false;
  const { protocol, hostname } = new URL(src);
  return protocol !== "https:" || !OPTIMIZED_HOSTS.has(hostname);
}

export function LightboxImage({ src, alt }: { src: string; alt: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const lightbox = useContext(LightboxContext);

  const image = (
    <Image
      src={src}
      alt={alt}
      width={0}
      height={0}
      sizes="(max-width: 780px) 100vw, 720px"
      unoptimized={isUnoptimizable(src)}
      className="h-auto w-full"
    />
  );

  // 카테고리 README와 용어집은 LightboxProvider 없이 본문을 그린다. 확대 없이 이미지만 보여준다.
  if (!lightbox) return <span className="block">{image}</span>;
  const { open } = lightbox;

  return (
    <span
      ref={ref}
      data-lightbox-image
      data-lightbox-src={src}
      data-lightbox-alt={alt}
      onClick={(e) => {
        // linked image (`[![alt](src)](url)`) 안에서는 lightbox 비활성 — 링크 네비게이션 우선
        if (e.currentTarget.closest("a")) return;
        if (ref.current) open(ref.current);
      }}
      className="block cursor-zoom-in"
      role="button"
      aria-label={`${alt || "이미지"} 확대`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.currentTarget.closest("a")) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (ref.current) open(ref.current);
        }
      }}
    >
      {image}
    </span>
  );
}
