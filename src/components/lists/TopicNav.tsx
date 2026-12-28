import Link from "next/link";

import { TopicMark } from "@/components/ui/topic-mark";
import type { TopicKey } from "@/lib/category-meta";
import { ETC_HREF, type TopicLink } from "./archive";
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
}

export function TopicNav({ topics, total, current, currentType, query }: TopicNavProps) {
  const links = [
    { key: "all" as const, name: "모든 글", color: "var(--color-ink)", href: "/posts/latest", count: total },
    ...topics,
  ];

  return (
    <nav aria-label="주제" className="sticky top-[calc(var(--stuck-head)+24px)] self-start narrow:static narrow:mb-9">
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
