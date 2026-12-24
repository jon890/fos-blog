import Link from "next/link";
import { PostMeta } from "@/components/ui/post-meta";
import { PostRow } from "@/components/ui/post-row";
import { SectionTitle } from "@/components/ui/section-title";
import type { PostData } from "@/infra/db/types";
import { HOME_COPY } from "./copy";
import { postHref } from "./home-posts";
import { ALL_LINK_CLASS, HOVER_TITLE_CLASS } from "./link-styles";
import { PostArt } from "./PostArt";

interface RecentPostsProps {
  /** 새로 쓴 순서. 첫 글을 크게 보인다. */
  posts: readonly PostData[];
  totalCount: number;
}

export function RecentPosts({ posts, totalCount }: RecentPostsProps) {
  const [lead, ...rest] = posts;
  return (
    <section>
      <SectionTitle>{HOME_COPY.recent.title}</SectionTitle>
      {lead ? (
        <>
          <Link href={postHref(lead.path)} className="group block pt-[18px] pb-[38px]">
            <PostArt
              post={lead}
              sizes="(max-width: 1100px) 100vw, 812px"
              className="aspect-[2.2] w-full phone:aspect-[1.6]"
            />
            <h3 className={`mt-6 text-[36px] leading-[1.36] phone:text-[27px] ${HOVER_TITLE_CLASS}`}>{lead.title}</h3>
            {lead.description && <p className="mt-3 max-w-[66ch] text-mut">{lead.description}</p>}
            <PostMeta category={lead.category} date={lead.createdAt} className="mt-3" />
          </Link>
          {rest.map((post) => (
            <PostRow
              key={post.path}
              href={postHref(post.path)}
              title={post.title}
              description={post.description}
              art={<PostArt post={post} sizes="184px" className="size-full" />}
              meta={<PostMeta category={post.category} date={post.createdAt} />}
            />
          ))}
          <Link href="/posts/latest" className={ALL_LINK_CLASS}>
            {HOME_COPY.recent.all(totalCount)}
          </Link>
        </>
      ) : (
        <p className="py-10 text-mut">{HOME_COPY.recent.empty}</p>
      )}
    </section>
  );
}
