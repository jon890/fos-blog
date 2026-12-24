import Link from "next/link";
import type { ReactNode } from "react";

import { getTopic } from "@/lib/category-meta";
import { cn } from "@/lib/utils";
import { PostDate } from "./post-date";

interface MonthTitleProps {
  /** monthKeyOf 가 만든 값. 예: "2026-12" */
  month: string;
  count: number;
  className?: string;
}

/** 달별 목록의 제목. 바로 아래에 PostLine 을 이어 놓는다. */
export function MonthTitle({ month, count, className }: MonthTitleProps) {
  const [year, number] = month.split("-");
  return (
    <div className={cn("flex items-baseline gap-3.5 border-b-2 border-ink pt-11 pb-2.5 first:pt-0", className)}>
      <h2 className="text-[25px]">{`${year}년 ${Number(number)}월`}</h2>
      <span className="text-[15px] text-mut">{count}편</span>
    </div>
  );
}

interface PostLineProps {
  href: string;
  /** 찾은 낱말을 mark 로 감싼 조각도 받는다 */
  title: ReactNode;
  /** 첫 칸. 비우면 날짜의 일을 보인다. 시리즈 화면은 차례 번호를 넘긴다 */
  lead?: ReactNode;
  date?: Date | string | null;
  /** 넘기면 끝 칸에 주제 이름을 보인다. 휴대폰에서는 숨긴다 */
  category?: string;
  className?: string;
}

/** 글 한 편을 한 줄로 보인다. */
export function PostLine({ href, title, lead, date, category, className }: PostLineProps) {
  return (
    <Link
      href={href}
      className={cn(
        "group grid grid-cols-[62px_minmax(0,1fr)_116px] items-baseline gap-[18px] border-b border-line py-3.5 phone:grid-cols-[52px_minmax(0,1fr)] phone:gap-3",
        className,
      )}
    >
      <span className="font-mono text-[15px] text-mut">{lead ?? <PostDate value={date} show="day" />}</span>
      <span className="font-serif text-[18.5px] leading-[1.52] font-bold tracking-[-0.022em] decoration-amber decoration-2 underline-offset-[6px] group-hover:underline phone:text-[17.5px]">
        {title}
      </span>
      {category !== undefined && (
        <span className="text-right text-[14.5px] text-mut phone:hidden">{getTopic(category).name}</span>
      )}
    </Link>
  );
}
