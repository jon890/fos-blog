import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const SIZES = {
  /** 화면 제목. 색 바탕 없이 시작하는 화면의 h1 */
  page: "text-[50px] leading-[1.3] phone:text-[38px]",
  /** 본문 안 구역의 제목 */
  section: "mb-2.5 text-[30px] leading-[1.35]",
  /** 옆 단의 제목. 아래에 굵은 줄이 있다 */
  aside: "border-b-2 border-ink pb-3 text-[21px]",
} as const;

interface SectionTitleProps extends ComponentProps<"h2"> {
  size?: keyof typeof SIZES;
}

export function SectionTitle({ size = "section", className, ...props }: SectionTitleProps) {
  const Tag = size === "page" ? "h1" : "h2";
  return <Tag className={cn(SIZES[size], className)} {...props} />;
}
