import Link from "next/link";

import { getTopic, topicKeyOf } from "@/lib/category-meta";
import { ETC_HREF, folderHref, type FolderLink } from "./archive";

const LINK_CLASS = "decoration-amber decoration-2 underline-offset-[6px] hover:underline";

/** 제목 위의 상위 폴더. 첫 칸은 주제이고, 표에 없는 폴더는 "그 밖의 글" 로 돌아간다. */
export function FolderParents({ pathSegments }: { pathSegments: string[] }) {
  const [topFolder, ...rest] = pathSegments;
  const isEtc = topicKeyOf(topFolder) === "etc";
  const folders = isEtc ? [topFolder, ...rest] : rest;
  const depth = pathSegments.length - folders.length;
  const parents = [
    { name: getTopic(topFolder).name, href: isEtc ? ETC_HREF : folderHref(topFolder) },
    ...folders.slice(0, -1).map((name, index) => ({
      name,
      href: folderHref(pathSegments.slice(0, depth + index + 1).join("/")),
    })),
  ];

  return (
    <nav aria-label="상위 폴더" className="mb-2">
      <ol className="flex flex-wrap gap-x-2 text-[16px] text-mut">
        {parents.map(({ name, href }) => (
          <li key={href} className="flex gap-x-2">
            <Link href={href} className={`text-link ${LINK_CLASS}`}>
              {name}
            </Link>
            <span aria-hidden>/</span>
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** 목록 위의 하위 폴더. 골라서 더 좁혀 본다. */
export function SubfolderNav({ folders }: { folders: FolderLink[] }) {
  return (
    <nav aria-label="하위 폴더" className="mb-11 border-y border-line py-4">
      <ul className="flex flex-wrap gap-x-7 gap-y-1">
        {folders.map(({ name, href, count }) => (
          <li key={href}>
            <Link href={href} className="group flex items-baseline gap-2 py-1 text-[16px]">
              <span className="font-semibold decoration-amber decoration-2 underline-offset-[6px] group-hover:underline">
                {name}
              </span>
              <small className="font-mono text-[15px] text-mut">
                {count}
                <span className="sr-only">편</span>
              </small>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
