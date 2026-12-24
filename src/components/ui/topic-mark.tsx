import { cn } from "@/lib/utils";

interface TopicMarkProps {
  color: string;
  className?: string;
}

/**
 * 주제 이름 앞에 놓는 작은 색 표시.
 * 주제 색은 흰 글자의 바탕으로 정한 진한 색이라 어두운 바탕에 묻힌다. 어두운 테마에서는 색을 그대로 두고 테두리를 두른다.
 */
export function TopicMark({ color, className }: TopicMarkProps) {
  return (
    <span
      aria-hidden
      className={cn("size-3 shrink-0 dark:border dark:border-mut", className)}
      style={{ backgroundColor: color }}
    />
  );
}
