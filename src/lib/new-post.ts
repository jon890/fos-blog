import { parseDate } from "./date-utils";

/** "새 글" 배지를 붙이는 날수. 한 주에 한 번쯤 들르는 독자가 지난번 뒤에 올라온 글을 알아보게 한 주로 둔다. */
export const NEW_POST_DAYS = 7;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 작성일이 최근 NEW_POST_DAYS 일 안인지 본다. 고친 글이 새 글로 보이지 않게 수정일은 받지 않는다.
 * 서버에서만 부르고 결과를 넘긴다. 브라우저에서 다시 계산하면 화면을 만든 시각과 달라 hydration 이 어긋난다.
 */
export function isNewPost(createdAt: Date | string | null | undefined, now: Date = new Date()): boolean {
  const written = parseDate(createdAt);
  return written !== null && now.getTime() - written.getTime() < NEW_POST_DAYS * DAY_MS;
}
