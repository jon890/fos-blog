import { notInArray, sql, type AnyColumn, type SQL } from "drizzle-orm";

/**
 * 글 목록과 글 수에서 빼는 첫 폴더. 소문자로 적는다.
 * 이 폴더의 글도 주소를 직접 열거나 사이트 안에서 검색하면 보인다.
 */
const UNLISTED_FOLDERS = ["resume"];

/** 첫 폴더만 비교하므로 `java/resume/a.md` 나 `resume-tips/a.md` 는 빼지 않는다. */
export function isUnlistedPath(path: string): boolean {
  return UNLISTED_FOLDERS.includes(path.split("/")[0].toLowerCase());
}

/** `isUnlistedPath` 와 같은 기준의 조회 조건. 조회한 뒤에 거르면 LIMIT 만큼 채워지지 않으므로 조건으로 뺀다. */
export function isListed(pathColumn: AnyColumn): SQL {
  return notInArray(sql`LOWER(SUBSTRING_INDEX(${pathColumn}, '/', 1))`, UNLISTED_FOLDERS);
}
