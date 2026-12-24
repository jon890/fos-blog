import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

interface FieldSectionProps extends ComponentProps<"section"> {
  as?: "section" | "header";
  /** 바탕색. 비우면 코발트(field)다. 글 화면은 getTopic(category).color 를 넘긴다. */
  color?: string;
}

/**
 * 화면 맨 위에 까는 색 바탕. 이 컴포넌트가 화면에 있으면 머리가 줄 위가 아니라 색 바탕 위에 겹친다.
 * 머리 높이(넓은 화면 84px, 휴대폰 66px)만큼 위쪽을 비우는 것은 쓰는 화면이 한다.
 */
export function FieldSection({ as: Tag = "section", color, className, style, ...props }: FieldSectionProps) {
  return (
    <Tag
      data-head="over"
      data-ground={color ? "topic" : undefined}
      className={cn("relative overflow-hidden bg-field text-on-field", className)}
      style={color ? { backgroundColor: color, ...style } : style}
      {...props}
    />
  );
}
