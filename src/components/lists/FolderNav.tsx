import { ChevronRight, Folder, FolderOpen } from "lucide-react";
import Link from "next/link";

import { getTopic, topicKeyOf } from "@/lib/category-meta";
import { folderTitle, type FolderMetas } from "@/lib/folder-meta";
import { folderHref, topicHref, type SubfolderLink } from "./archive";

const LINK_CLASS = "decoration-amber decoration-2 underline-offset-[6px] hover:underline";

/** 제목 위의 상위 폴더. 첫 칸은 주제이고, 표에 없는 폴더는 "그 밖의 글" 로 돌아간다. */
export function FolderParents({ pathSegments, metas }: { pathSegments: string[]; metas: FolderMetas }) {
  const [topFolder, ...rest] = pathSegments;
  const topicKey = topicKeyOf(topFolder);
  const folders = topicKey === "etc" ? [topFolder, ...rest] : rest;
  const depth = pathSegments.length - folders.length;
  const parents = [
    { name: getTopic(topFolder).name, href: topicHref(topicKey) },
    ...folders.slice(0, -1).map((_, index) => {
      const path = pathSegments.slice(0, depth + index + 1).join("/");
      return { name: folderTitle(path, metas), href: folderHref(path) };
    }),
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

/** 목록 위의 하위 폴더. 칸 전체를 눌러 들어가고, 들어가기 전에 설명과 안의 폴더를 보인다. 설명이 없으면 최근 글로 대신한다. */
export function SubfolderNav({ folders }: { folders: SubfolderLink[] }) {
  return (
    <nav aria-label="하위 폴더" className="mb-14">
      <h2 className="border-b-2 border-ink pb-3 text-[21px] leading-[1.46] font-bold">폴더 {folders.length}개</h2>
      <ul className="grid grid-cols-2 gap-x-10 tablet:grid-cols-1">
        {folders.map(({ name, description, href, count, folders: inner, latestTitle }) => (
          <li key={href} className="border-b border-line">
            <Link
              href={href}
              className="group grid h-full grid-cols-[28px_minmax(0,1fr)_auto] items-start gap-x-3 py-4 hover:bg-soft"
            >
              <span aria-hidden className="pt-[3px] text-link">
                <Folder className="size-[22px] group-hover:hidden" />
                <FolderOpen className="hidden size-[22px] group-hover:block" />
              </span>
              <span className="min-w-0">
                <span className="block text-[18px] leading-[1.5] font-semibold decoration-amber decoration-2 underline-offset-[6px] group-hover:underline">
                  {name}
                </span>
                {description ? (
                  <span className="mt-0.5 block text-[15px] leading-[1.6] text-mut">{description}</span>
                ) : (
                  <span className="mt-0.5 block truncate text-[15px] text-mut">최근 글: {latestTitle}</span>
                )}
                {inner.length > 0 && (
                  <span className="mt-0.5 block truncate text-[15px] text-mut">안의 폴더: {inner.join(", ")}</span>
                )}
              </span>
              <span className="flex items-center gap-1 pt-[3px] pr-1 font-mono text-[15px] text-mut">
                {count}편
                <ChevronRight aria-hidden className="size-4" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
