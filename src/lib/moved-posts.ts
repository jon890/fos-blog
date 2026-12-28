import movedPosts from "./moved-posts.json";

// 옮긴 글의 옛 경로와 지금 경로. scripts/update-moved-posts.ts 가 글 저장소의 git 이력으로 만든다.
const table: Readonly<Record<string, string>> = movedPosts;

/** 표에서 찾는 열쇠. 글 조회가 대소문자를 가리지 않으므로 옛 주소도 같게 찾는다. */
export function movedPostKey(path: string): string {
  return path.normalize("NFC").toLowerCase();
}

/** 옮긴 글이면 지금 경로, 아니면 null. 글을 찾지 못했을 때만 부른다. */
export function findMovedPost(path: string): string | null {
  const key = movedPostKey(path);
  if (!Object.hasOwn(table, key)) return null;
  const target = table[key];
  // 옮겼다가 되돌린 글은 자기 자신을 가리킨다. 보내면 같은 주소를 끝없이 돈다.
  return movedPostKey(target) === key ? null : target;
}
