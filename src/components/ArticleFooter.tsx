import Link from "next/link";
import { getTopic, topicKeyOf } from "@/lib/category-meta";
import { tagHref } from "@/lib/path-utils";
import { cn } from "@/lib/utils";
import { folderHref, postHref } from "./lists/archive";

interface SeriesPost {
  title: string;
  slug: string;
}

interface ArticleFooterProps {
  /** 글이 놓인 폴더와 글 머리에 더 적은 폴더 */
  categories: string[];
  tags?: string[];
  prevInSeries?: SeriesPost | null;
  nextInSeries?: SeriesPost | null;
}

function SeriesLink({ label, post, className }: { label: string; post: SeriesPost; className?: string }) {
  return (
    <Link
      href={postHref(post.slug)}
      className={cn("group block border-b border-line py-5", className)}
    >
      <span className="block text-[15px] text-mut">{label}</span>
      <span className="mt-1 block font-serif text-[18.5px] leading-[1.52] font-bold tracking-[-0.022em] decoration-amber decoration-2 underline-offset-[6px] group-hover:underline">
        {post.title}
      </span>
    </Link>
  );
}

function LinkRow({ label, links }: { label: string; links: { text: string; href: string }[] }) {
  if (links.length === 0) return null;
  return (
    <div className="flex gap-5">
      <dt className="w-9 flex-none font-semibold">{label}</dt>
      <dd className="flex flex-wrap gap-x-4 gap-y-1">
        {links.map(({ text, href }) => (
          <Link
            key={href}
            href={href}
            className="text-mut decoration-amber decoration-2 underline-offset-[6px] hover:text-ink hover:underline"
          >
            {text}
          </Link>
        ))}
      </dd>
    </div>
  );
}

/** 주제 표에 없는 폴더와 하위 폴더는 폴더 이름으로 보인다. */
function categoryName(category: string): string {
  return category.includes("/") || topicKeyOf(category) === "etc" ? category : getTopic(category).name;
}

/** 본문 끝. 시리즈의 이전 글과 다음 글, 글의 주제와 태그를 보인다. */
export function ArticleFooter({ categories, tags = [], prevInSeries, nextInSeries }: ArticleFooterProps) {
  return (
    <footer className="mt-[72px]">
      {(prevInSeries || nextInSeries) && (
        <nav
          aria-label="시리즈의 이전 글과 다음 글"
          className="mb-9 grid grid-cols-2 gap-x-9 border-t-2 border-ink phone:grid-cols-1"
        >
          {prevInSeries && <SeriesLink label="이전 글" post={prevInSeries} />}
          {nextInSeries && (
            <SeriesLink label="다음 글" post={nextInSeries} className="col-start-2 phone:col-start-1" />
          )}
        </nav>
      )}
      <dl className="space-y-2 text-[16px]">
        <LinkRow
          label="주제"
          links={categories.map((category) => ({
            text: categoryName(category),
            href: folderHref(category),
          }))}
        />
        <LinkRow
          label="태그"
          // 대소문자만 다른 태그는 주소가 같으므로 하나만 보인다.
          links={[...new Map(tags.map((tag) => [tagHref(tag), tag]))].map(([href, tag]) => ({ text: `#${tag}`, href }))}
        />
      </dl>
    </footer>
  );
}
