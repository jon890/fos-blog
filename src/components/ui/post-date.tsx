import { formatDate } from "@/lib/date-utils";

type DateValue = Date | string | null | undefined;

/** 한국 시간 기준 [연, 월, 일]. 날짜가 없거나 잘못됐으면 null */
function partsOf(value: DateValue): [string, string, string] | null {
  const text = formatDate(value);
  return text ? (text.split(".") as [string, string, string]) : null;
}

/** 목록을 달마다 묶을 때 쓰는 열쇠. 예: "2026-12" */
export function monthKeyOf(value: DateValue): string {
  return partsOf(value)?.slice(0, 2).join("-") ?? "";
}

interface PostDateProps {
  value: DateValue;
  /** full: 2026년 12월 3일, day: 3일 */
  show?: "full" | "day";
  className?: string;
}

export function PostDate({ value, show = "full", className }: PostDateProps) {
  const parts = partsOf(value);
  if (!parts) return null;
  const [year, month, day] = parts;
  return (
    <time dateTime={parts.join("-")} className={className}>
      {show === "day" ? `${Number(day)}일` : `${year}년 ${Number(month)}월 ${Number(day)}일`}
    </time>
  );
}
