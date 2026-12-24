import { Search } from "lucide-react";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

interface SearchFieldProps extends Omit<ComponentProps<"input">, "type"> {
  /** 화면에는 보이지 않고 화면 읽기 도구가 읽는 이름 */
  label: string;
}

/** 목록 위에 놓는 찾기 입력칸. className 은 바깥 틀에 붙는다. 자바스크립트를 끄면 찾을 수 없으므로 숨긴다. */
export function SearchField({ label, className, ...props }: SearchFieldProps) {
  return (
    <label
      className={cn(
        "noscript:hidden flex h-[54px] max-w-[560px] items-center gap-3 border-b-2 border-ink outline-offset-3 outline-focus focus-within:border-link has-[:focus-visible]:outline-3",
        className,
      )}
    >
      <Search aria-hidden className="size-[19px] shrink-0" />
      <span className="sr-only">{label}</span>
      <input
        type="search"
        className="h-full min-w-0 flex-1 bg-transparent text-[19px] outline-none placeholder:text-mut"
        {...props}
      />
    </label>
  );
}
