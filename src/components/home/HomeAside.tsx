import Link from "next/link";
import { SectionTitle } from "@/components/ui/section-title";
import type { PostData } from "@/infra/db/types";
import { TOPICS } from "@/lib/category-meta";
import { HOME_COPY } from "./copy";
import { postHref, topicHref, type TopicCount } from "./home-posts";
import { ALL_LINK_CLASS } from "./link-styles";

const HOVER_LINK_CLASS = "decoration-amber decoration-2 underline-offset-[6px] hover:underline";

interface HomeAsideProps {
  popularPosts: readonly Pick<PostData, "path" | "title">[];
  topics: readonly TopicCount[];
}

/** 새로 쓴 글 옆의 단: 많이 읽은 글과 주제 */
export function HomeAside({ popularPosts, topics }: HomeAsideProps) {
  if (popularPosts.length === 0 && topics.length === 0) return null;
  return (
    <aside className="flex flex-col gap-14 narrow:mt-16 narrow:grid narrow:grid-cols-2 narrow:gap-10 phone:grid-cols-1">
      {popularPosts.length > 0 && (
        <section>
          <SectionTitle size="aside">{HOME_COPY.popular.title}</SectionTitle>
          <ol>
            {popularPosts.map((post, index) => (
              <li
                key={post.path}
                className="grid grid-cols-[26px_minmax(0,1fr)] border-b border-line py-3.5 text-[16px] leading-[1.55]"
              >
                <span aria-hidden="true" className="font-mono font-medium text-red">
                  {index + 1}
                </span>
                <Link href={postHref(post.path)} className={HOVER_LINK_CLASS}>
                  {post.title}
                </Link>
              </li>
            ))}
          </ol>
          <Link href="/posts/popular" className={ALL_LINK_CLASS}>
            {HOME_COPY.popular.all}
          </Link>
        </section>
      )}
      {topics.length > 0 && (
        <section>
          <SectionTitle size="aside">{HOME_COPY.topics}</SectionTitle>
          <ul>
            {topics.map(({ key, count }) => (
              <li key={key}>
                <Link href={topicHref(key)} className={`flex items-center gap-3 py-[9px] text-[16px] ${HOVER_LINK_CLASS}`}>
                  <span aria-hidden="true" className="size-3" style={{ backgroundColor: TOPICS[key].color }} />
                  {TOPICS[key].name}
                  <span className="ml-auto font-mono text-[15px] text-mut">
                    {count}
                    <span className="sr-only">편</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </aside>
  );
}
