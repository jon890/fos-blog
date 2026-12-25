import Link from "next/link";
import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

interface PostRowProps {
  href: string;
  title: string;
  /** 요약. 두 줄까지 보이고 휴대폰에서는 숨긴다 */
  description?: string | null;
  /** 오른쪽 그림. 184×124(휴대폰 104×88) 자리를 채우는 요소를 넘긴다 */
  art: ReactNode;
  /** 보통 PostMeta 를 넘긴다 */
  meta?: ReactNode;
  className?: string;
}

/** 그림이 있는 글 한 줄. 홈의 새로 쓴 글, 글 끝의 이어서 읽기, 인기 글이 쓴다. */
export function PostRow({ href, title, description, art, meta, className }: PostRowProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group grid grid-cols-[minmax(0,1fr)_184px] items-start gap-9 border-t border-line py-7 phone:grid-cols-[minmax(0,1fr)_104px] phone:gap-[18px] phone:py-[22px]",
        className,
      )}
    >
      <div>
        <h3 className="text-[23px] leading-[1.46] decoration-amber decoration-2 underline-offset-[6px] group-hover:underline phone:text-[19.5px]">
          {title}
        </h3>
        {description && (
          <p className="mt-2 line-clamp-2 text-[16px] leading-[1.68] text-mut phone:hidden">{description}</p>
        )}
        {meta && <div className="mt-3">{meta}</div>}
      </div>
      <div className="relative h-[124px] w-[184px] overflow-hidden bg-soft phone:h-[88px] phone:w-[104px]">{art}</div>
    </Link>
  );
}
