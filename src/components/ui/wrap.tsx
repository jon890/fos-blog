import type { ComponentProps, ElementType } from "react";

import { cn } from "@/lib/utils";

type WrapProps<T extends ElementType> = { as?: T } & Omit<ComponentProps<T>, "as">;

/** 바깥 여백과 최대 폭. 화면의 내용은 모두 이 안에 두어 머리, 본문, 꼬리의 왼쪽 끝을 맞춘다. */
export function Wrap<T extends ElementType = "div">({ as, className, ...props }: WrapProps<T>) {
  const Tag: ElementType = as ?? "div";
  return (
    <Tag
      className={cn("mx-auto w-full max-w-[calc(var(--max)+var(--pad)*2)] px-[var(--pad)]", className)}
      {...props}
    />
  );
}
