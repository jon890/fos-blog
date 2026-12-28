import Link from "next/link";
import { postHref } from "@/components/lists/archive";
import { PostArt } from "@/components/lists/PostArt";
import { PostMeta } from "@/components/ui/post-meta";
import { PostRow } from "@/components/ui/post-row";
import { SectionTitle } from "@/components/ui/section-title";
import type { PostData } from "@/infra/db/types";
import { isNewPost } from "@/lib/new-post";
import { HOME_COPY } from "./copy";
import { ALL_LINK_CLASS, HOVER_TITLE_CLASS } from "./link-styles";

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
            <div className="relative aspect-[2.2] overflow-hidden bg-soft phone:aspect-[1.6]">
              <PostArt
                path={lead.path}
                title={lead.title}
                thumbnailUrl={lead.thumbnailUrl}
                sizes="(max-width: 1100px) 100vw, 812px"
              />
            </div>
            <h3 className={`mt-6 text-[36px] leading-[1.36] phone:text-[27px] ${HOVER_TITLE_CLASS}`}>{lead.title}</h3>
            {lead.description && <p className="mt-3 max-w-[66ch] text-mut">{lead.description}</p>}
            <PostMeta
              category={lead.category}
              date={lead.createdAt}
              updated={lead.updatedAt}
              isNew={isNewPost(lead.createdAt)}
              className="mt-3"
            />
          </Link>
          {rest.map((post) => (
            <PostRow
              key={post.path}
              href={postHref(post.path)}
              title={post.title}
              description={post.description}
              art={<PostArt path={post.path} title={post.title} thumbnailUrl={post.thumbnailUrl} />}
              meta={
                <PostMeta
                  category={post.category}
                  date={post.createdAt}
                  updated={post.updatedAt}
                  isNew={isNewPost(post.createdAt)}
                />
              }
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
