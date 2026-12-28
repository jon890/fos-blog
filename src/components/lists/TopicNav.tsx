import Link from "next/link";

import { TopicMark } from "@/components/ui/topic-mark";
import { cn } from "@/lib/utils";
import type { TopicKey } from "@/lib/category-meta";
import { ETC_HREF, type FolderLink, type TopicLink } from "./archive";
import { withQuery } from "./useArchiveSearch";

interface TopicNavProps {
  topics: readonly TopicLink[];
  /** 활성 글 전체의 수 */
  total: number;
  current: TopicKey | "all";
  /** 지금 화면이 그 주제의 첫 화면이면 page, 주제 안의 하위 폴더면 true */
  currentType: "page" | "true";
  /** 찾던 낱말. 주제를 옮겨도 이어서 찾는다 */
  query: string;
  /** 지금 주제에 든 폴더. 옆 폴더로 바로 옮기게 주제 아래에 편다. 폴더 화면만 넘긴다 */
  folders?: readonly FolderLink[];
  /** 지금 화면의 폴더 주소. 더 안쪽 폴더의 화면이어도 그 폴더를 표시한다 */
  currentHref?: string;
}

export function TopicNav({ topics, total, current, currentType, query, folders, currentHref = "" }: TopicNavProps) {
  const links = [
    { key: "all" as const, name: "모든 글", color: "var(--color-ink)", href: "/posts/latest", count: total },
    ...topics,
  ];

  return (
    <nav
      aria-label="주제"
      className={cn(
        // 펼친 폴더까지 화면보다 길면 옆 단만 따로 스크롤한다.
        "sticky top-[calc(var(--stuck-head)+24px)] max-h-[calc(100dvh-var(--stuck-head)-48px)] self-start overflow-y-auto [scrollbar-width:none] narrow:static narrow:max-h-none narrow:overflow-visible",
        // 좁은 화면의 폴더 화면에서는 그 폴더의 글이 먼저 보이게 끝에 둔다.
        folders ? "narrow:order-last narrow:mt-14" : "narrow:mb-9",
      )}
    >
      <ul className="narrow:flex narrow:flex-wrap narrow:gap-x-5 narrow:gap-y-1">
        {links.map(({ key, name, color, href, count }) => (
          <li key={key}>
            <Link
              href={href === ETC_HREF ? href : withQuery(href, query)}
              // 낱말을 칠 때마다 주소가 바뀌므로 찾는 동안에는 미리 받지 않는다.
              prefetch={query ? false : undefined}
              aria-current={key === current ? currentType : undefined}
              className="flex items-center gap-3 py-2 text-[16px] text-mut hover:text-ink aria-[current]:font-semibold aria-[current]:text-ink"
            >
              <TopicMark color={color} />
              {name}
              <small className="ml-auto font-mono text-[15px] font-normal narrow:ml-0">
                {count}
                <span className="sr-only">편</span>
              </small>
            </Link>
            {key === current && folders && folders.length > 0 && (
              // 좁은 화면에서는 바로 아래에 폴더 칸이나 상위 폴더 링크가 있어 숨긴다.
              <ul aria-label={`${name} 폴더`} className="mb-2 ml-[5px] border-l border-line narrow:hidden">
                {folders.map((folder) => (
                  <li key={folder.href}>
                    <Link
                      href={withQuery(folder.href, query)}
                      prefetch={query ? false : undefined}
                      aria-current={
                        folder.href === currentHref
                          ? "page"
                          : currentHref.startsWith(`${folder.href}/`)
                            ? "true"
                            : undefined
                      }
                      className="flex items-baseline gap-3 py-1.5 pl-[18px] text-[15px] leading-[1.5] text-mut hover:text-ink aria-[current]:font-semibold aria-[current]:text-ink"
                    >
                      {folder.name}
                      <small className="ml-auto font-mono text-[14px] font-normal">
                        {folder.count}
                        <span className="sr-only">편</span>
                      </small>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
      <Link
        href="/posts/popular"
        className="mt-3 block border-t border-line pt-3 text-[16px] text-mut hover:text-ink narrow:mt-1 narrow:inline-block narrow:border-t-0 narrow:py-2"
      >
        많이 읽은 글 보기
      </Link>
    </nav>
  );
}
