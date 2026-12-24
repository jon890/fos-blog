/** 화면에 보이는 날짜의 기준 시간대. 서버나 브라우저의 시간대를 따르지 않는다. */
export const DISPLAY_TIME_ZONE = "Asia/Seoul";

const datePartsFormat = new Intl.DateTimeFormat("ko-KR", {
  timeZone: DISPLAY_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// MAX(updated_at) 같은 집계 결과는 "2026-01-05 12:34:56" 처럼 시간대 없는 UTC 문자열로 온다.
// new Date() 는 이 형식을 실행 환경의 시간대로 읽으므로 UTC 로 고정한다.
const ZONELESS_DATE_TIME = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/;

export function parseDate(value: Date | string | null | undefined): Date | null {
  if (!value) return null;
  const date = typeof value === "string" ? new Date(value.replace(ZONELESS_DATE_TIME, "$1T$2Z")) : value;
  return Number.isNaN(date.getTime()) ? null : date;
}

function getDateParts(date: Date): { year: string; month: string; day: string } {
  const parts = { year: "", month: "", day: "" };
  for (const { type, value } of datePartsFormat.formatToParts(date)) {
    if (type === "year" || type === "month" || type === "day") parts[type] = value;
  }
  return parts;
}

/** 한국 시간 기준 YYYY.MM.DD */
export function formatDate(value: Date | string | null | undefined): string {
  const date = parseDate(value);
  if (!date) return "";
  const { year, month, day } = getDateParts(date);
  return `${year}.${month}.${day}`;
}

/** 한국 시간 기준 연도 */
export function getDisplayYear(date: Date = new Date()): string {
  return getDateParts(date).year;
}
