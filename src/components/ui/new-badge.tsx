import { cn } from "@/lib/utils";

interface NewBadgeProps {
  /** field: 색 바탕 위(글 화면의 머리) */
  tone?: "plain" | "field";
  className?: string;
}

/**
 * 최근에 쓴 글의 표시. 붙일지는 서버가 isNewPost 로 정한다.
 * 색 바탕 위에서는 주제마다 바탕색이 달라, 두 테마에서 모두 흰 바탕에 짙은 글자를 쓴다.
 */
export function NewBadge({ tone = "plain", className }: NewBadgeProps) {
  return (
    <span
      className={cn(
        "px-[7px] py-[2px] font-sans text-[13px] leading-[1.4] font-semibold tracking-normal whitespace-nowrap",
        tone === "field" ? "bg-on-field text-label-ink" : "bg-link text-bg",
        className,
      )}
    >
      새 글
    </span>
  );
}
