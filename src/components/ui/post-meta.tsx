import type { ReactNode } from "react";

import { getTopic } from "@/lib/category-meta";
import { formatDate } from "@/lib/date-utils";
import { cn } from "@/lib/utils";
import { PostDate } from "./post-date";

type DateValue = Date | string | null | undefined;

interface PostMetaProps {
  category: string;
  /** 작성일 */
  date: DateValue;
  /** 수정일. 한국 날짜가 작성일과 다를 때만 "2026년 12월 28일 수정" 을 보인다 */
  updated?: DateValue;
  /** 넘기면 "1,234번 읽음" 을 보인다 */
  views?: number;
  /** field: 색 바탕 위(글 화면의 머리) */
  tone?: "plain" | "field";
  className?: string;
  /** 저자처럼 화면마다 더 보일 것. 날짜 뒤에 붙는다 */
  children?: ReactNode;
}

/** 글 정보 줄: 주제, 작성일과 수정일, 읽은 수 */
export function PostMeta({ category, date, updated, views, tone = "plain", className, children }: PostMetaProps) {
  const onField = tone === "field";
  const updatedOn = formatDate(updated);
  return (
    <p
      className={cn(
        "flex flex-wrap gap-x-3.5",
        onField ? "text-[16px] text-on-field" : "text-[15px] text-mut",
        className,
      )}
    >
      <b className={cn("font-semibold", !onField && "text-ink")}>{getTopic(category).name}</b>
      <PostDate value={date} />
      {updatedOn && updatedOn !== formatDate(date) && (
        <span>
          <PostDate value={updated} /> 수정
        </span>
      )}
      {children}
      {views !== undefined && <span>{views.toLocaleString("ko")}번 읽음</span>}
    </p>
  );
}
