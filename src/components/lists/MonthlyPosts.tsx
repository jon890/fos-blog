import type { ReactNode } from "react";

import { monthKeyOf } from "@/components/ui/post-date";
import { MonthTitle, PostLine } from "@/components/ui/post-line";
import { getTopic } from "@/lib/category-meta";
import { postHref, type ArchivePost } from "./archive";

const NO_WORDS: readonly string[] = [];

function groupByMonth(posts: readonly ArchivePost[]): Array<[month: string, posts: ArchivePost[]]> {
  const months = new Map<string, ArchivePost[]>();
  for (const post of posts) {
    const month = monthKeyOf(post.date);
    const group = months.get(month);
    if (group) group.push(post);
    else months.set(month, [post]);
  }
  return [...months];
}

function highlight(title: string, words: readonly string[]): ReactNode {
  if (words.length === 0) return title;
  const pattern = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
  // 괄호로 묶어 나누면 홀수 번째 조각이 찾은 낱말이다.
  return title.split(new RegExp(`(${pattern})`, "gi")).map((part, index) =>
    index % 2 === 1 ? (
      <mark key={index} className="bg-amber">
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

interface MonthlyPostsProps {
  /** 쓴 날짜의 역순 */
  posts: readonly ArchivePost[];
  /** 제목에서 표시할 낱말 */
  words?: readonly string[];
}

/** 달마다 나눈 한 줄 목록. 최신 글, 주제, 태그가 쓴다. */
export function MonthlyPosts({ posts, words = NO_WORDS }: MonthlyPostsProps) {
  return (
    <div>
      {groupByMonth(posts).map(([month, monthPosts], index) => (
        <section key={month} className={index === 0 ? undefined : "pt-11"}>
          <MonthTitle month={month} count={monthPosts.length} />
          <ul>
            {monthPosts.map((post) => (
              <li key={post.path}>
                <PostLine
                  href={postHref(post.path)}
                  title={highlight(post.title, words)}
                  date={post.date}
                  isNew={post.isNew}
                  label={post.folder ?? getTopic(post.path).name}
                />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
