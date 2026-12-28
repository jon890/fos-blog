import { parseFrontMatter, stripLeadingH1 } from "@/lib/markdown";

/** 폴더의 README 앞표지에 적은 이름과 설명. 적지 않은 값은 없다. */
export interface FolderMeta {
  title?: string;
  description?: string;
}

/** 폴더의 소문자 경로로 찾는다. 글 저장소와 주소의 대소문자가 다를 수 있다. */
export type FolderMetas = ReadonlyMap<string, FolderMeta>;

export function readFolderMetas(readmes: { path: string; readme: string }[]): FolderMetas {
  return new Map(
    readmes.map(({ path, readme }) => {
      const { title, description } = parseFrontMatter(readme).frontMatter;
      return [path.toLowerCase(), { title: title || undefined, description: description || undefined }];
    }),
  );
}

/** 화면에 보일 폴더 이름. README 에 이름이 없으면 폴더 이름을 그대로 쓴다. */
export function folderTitle(folderPath: string, metas: FolderMetas): string {
  return metas.get(folderPath.toLowerCase())?.title ?? folderPath.slice(folderPath.lastIndexOf("/") + 1);
}

/** 화면에 보일 README 본문. 앞표지와 제목만 있으면 빈 문자열이다. */
export function readmeBody(readme: string | null): string {
  return readme ? stripLeadingH1(parseFrontMatter(readme).content).trim() : "";
}
