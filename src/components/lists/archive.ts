import { TOPICS, topicKeyOf, type TopicKey } from "@/lib/category-meta";
import { formatDate } from "@/lib/date-utils";
import { folderTitle, type FolderMetas } from "@/lib/folder-meta";
import { isNewPost } from "@/lib/new-post";
import { folderHref, postHref } from "@/lib/path-utils";

// 서비스와 본문 링크도 같은 주소를 만들어야 해서 구현은 lib 에 둔다.
export { folderHref, postHref };

/** 글 목록 한 줄. 목록은 모든 글을 브라우저로 보내므로 필요한 값만 담는다. */
export interface ArchivePost {
  path: string;
  title: string;
  /** 쓴 날짜. 한국 시간 기준 "2026-12-01" */
  date: string;
  /** 최근에 쓴 글. 아니면 넣지 않는다. 목록을 브라우저가 다시 그리므로 서버에서 정한다 */
  isNew?: true;
  /** 폴더 화면에서 글이 든 하위 폴더의 이름. 그 폴더에 바로 든 글이면 빈 문자열이다. 없으면 목록이 주제 이름을 보인다 */
  folder?: string;
}

interface FolderedPost {
  path: string;
  /** 앞표지가 적은 다른 폴더. 폴더 화면은 여기에 자기 경로가 있는 글도 보인다 */
  categories: string[];
}

interface CategorizedPost extends FolderedPost {
  /** 첫 폴더 이름 */
  category: string;
}

export interface FolderLink {
  name: string;
  href: string;
  count: number;
}

/** 폴더 화면의 하위 폴더 한 칸. 들어가기 전에 무엇이 들었는지 보인다. */
export interface SubfolderLink extends FolderLink {
  /** README 앞표지의 설명 */
  description?: string;
  /** 그 안에 든 폴더의 이름 */
  folders: string[];
  /** 가장 최근에 쓴 글의 제목 */
  latestTitle: string;
}

interface DatedPost extends FolderedPost {
  title: string;
  createdAt: Date;
}

export interface TopicLink extends FolderLink {
  key: TopicKey;
  color: string;
}

export function toArchivePost(post: { path: string; title: string; createdAt: Date }): ArchivePost {
  return {
    path: post.path,
    title: post.title,
    date: formatDate(post.createdAt).replaceAll(".", "-"),
    ...(isNewPost(post.createdAt) && { isNew: true }),
  };
}

/** 폴더 화면의 글 한 줄. 주제가 모두 같으므로 글이 든 하위 폴더를 보인다. 다른 폴더에서 온 글은 주제 이름을 그대로 둔다. */
export function toFolderPost(
  post: { path: string; title: string; createdAt: Date },
  folderPath: string,
  metas: FolderMetas,
): ArchivePost {
  const row = toArchivePost(post);
  if (!post.path.toLowerCase().startsWith(`${folderPath.toLowerCase()}/`)) return row;
  const depth = folderPath.split("/").length;
  const parts = post.path.split("/");
  return { ...row, folder: parts.length > depth + 1 ? folderTitle(parts.slice(0, depth + 1).join("/"), metas) : "" };
}

/** 표에 없는 폴더를 모아 둔 자리. 주제 목록 화면이 이 id 로 구역을 만든다. */
export const ETC_SECTION_ID = "etc";
export const ETC_HREF = `/categories#${ETC_SECTION_ID}`;

/** 주제의 첫 화면. 화면이 따로 없는 "그 밖의 글" 은 주제 목록의 그 자리로 보낸다. */
export function topicHref(key: TopicKey): string {
  return key === "etc" ? ETC_HREF : folderHref(key);
}

/**
 * 폴더 화면이 보여 줄 글: 하위 폴더까지의 글과, `categories` 에 그 폴더를 적은 다른 폴더의 글.
 * 주소가 소문자로 정규화되므로 대소문자를 가리지 않는다. 옆에 적는 글 수도 이 함수로 센다.
 */
export function postsInFolder<T extends FolderedPost>(posts: T[], folderPath: string): T[] {
  const folder = folderPath.toLowerCase();
  const prefix = `${folder}/`;
  return posts.filter(
    ({ path, categories }) =>
      path.toLowerCase().startsWith(prefix) || categories.some((category) => category.toLowerCase() === folder),
  );
}

function byCount(a: FolderLink, b: FolderLink): number {
  return b.count - a.count || a.name.localeCompare(b.name, "ko");
}

/** 대소문자만 다른 이름은 하나로 본다. 화면에는 먼저 나온 표기를 쓴다. */
function uniqueNames(names: string[]): string[] {
  const unique = new Map<string, string>();
  for (const name of names) {
    if (!unique.has(name.toLowerCase())) unique.set(name.toLowerCase(), name);
  }
  return [...unique.values()];
}

function topFolderNames(posts: CategorizedPost[]): string[] {
  return uniqueNames(posts.map(({ category }) => category));
}

function isEtc(folder: string): boolean {
  return topicKeyOf(folder) === "etc";
}

/** 주제 정보 표에 없는 첫 폴더. "그 밖의 글" 에 묶어 보인다. */
export function listEtcFolders(posts: CategorizedPost[]): FolderLink[] {
  return topFolderNames(posts)
    .filter(isEtc)
    .map((name) => ({ name, href: folderHref(name), count: postsInFolder(posts, name).length }))
    .sort(byCount);
}

/** 글이 있는 주제를 글이 많은 순서로 돌려준다. "그 밖의 글" 은 언제나 끝이다. 홈과 목록 화면이 함께 쓴다. */
export function listTopics(posts: CategorizedPost[]): TopicLink[] {
  const folders = topFolderNames(posts);
  const topics = folders
    .filter((folder) => !isEtc(folder))
    .map((folder) => {
      const key = topicKeyOf(folder);
      const { name, color } = TOPICS[key];
      return { key, name, color, href: topicHref(key), count: postsInFolder(posts, folder).length };
    })
    .sort(byCount);

  const etcPaths = new Set(
    folders.filter(isEtc).flatMap((folder) => postsInFolder(posts, folder).map(({ path }) => path)),
  );
  if (etcPaths.size === 0) return topics;
  const { name, color } = TOPICS.etc;
  return [...topics, { key: "etc", name, color, href: topicHref("etc"), count: etcPaths.size }];
}

/**
 * 폴더의 원래 표기. 주소는 소문자라 화면에 보일 이름을 글 경로에서 찾는다.
 * 다른 폴더의 글이 분류로만 적은 폴더는 그 표기를 쓰고, 글이 없는 폴더는 받은 값을 그대로 돌려준다.
 */
export function originalFolderPath(posts: FolderedPost[], folderPath: string): string {
  const folder = folderPath.toLowerCase();
  const inside = posts.find(({ path }) => path.toLowerCase().startsWith(`${folder}/`));
  if (inside) return inside.path.split("/").slice(0, folderPath.split("/").length).join("/");
  return posts.flatMap(({ categories }) => categories).find((name) => name.toLowerCase() === folder) ?? folderPath;
}

function childFolderPaths(posts: FolderedPost[], folderPath: string): string[] {
  const prefix = `${folderPath.toLowerCase()}/`;
  const depth = folderPath.split("/").length;
  return uniqueNames(
    posts
      .filter(({ path }) => path.toLowerCase().startsWith(prefix) && path.split("/").length > depth + 1)
      .map(({ path }) =>
        path
          .split("/")
          .slice(0, depth + 1)
          .join("/"),
      ),
  );
}

/** 바로 아래 폴더를 글이 많은 순서로 돌려준다 */
export function listSubfolders(posts: DatedPost[], folderPath: string, metas: FolderMetas): SubfolderLink[] {
  return childFolderPaths(posts, folderPath)
    .map((path) => {
      const inside = postsInFolder(posts, path);
      return {
        name: folderTitle(path, metas),
        description: metas.get(path.toLowerCase())?.description,
        href: folderHref(path),
        count: inside.length,
        folders: childFolderPaths(posts, path)
          .map((inner) => folderTitle(inner, metas))
          .sort((a, b) => a.localeCompare(b, "ko")),
        latestTitle: inside.reduce((latest, post) => (post.createdAt > latest.createdAt ? post : latest)).title,
      };
    })
    .sort(byCount);
}
