import type { PostData } from "@/infra/db/types";
import { getTopic } from "@/lib/category-meta";
import { RelatedPostsArt } from "./RelatedPostsArt";
import { PostMeta } from "./ui/post-meta";
import { PostRow } from "./ui/post-row";
import { SectionTitle } from "./ui/section-title";
import { Wrap } from "./ui/wrap";

interface RelatedPostsProps {
  /** 지금 읽는 글의 주제. 관련 글은 같은 폴더에서 고른다 */
  category: string;
  posts: PostData[];
}

export function RelatedPosts({ category, posts }: RelatedPostsProps) {
  if (posts.length === 0) return null;

  return (
    <Wrap as="section" className="pt-[100px]">
      <SectionTitle>{getTopic(category).name}, 이어서 읽기</SectionTitle>
      {posts.map((post) => {
        const topic = getTopic(post.category);
        return (
          <PostRow
            key={post.path}
            href={`/posts/${post.slug.split("/").map(encodeURIComponent).join("/")}`}
            title={post.title}
            description={post.description}
            art={
              <RelatedPostsArt
                thumbnailUrl={post.thumbnailUrl}
                title={post.title}
                path={post.path}
                background={topic.color}
                topicScene={topic.scene}
              />
            }
            meta={<PostMeta category={post.category} date={post.createdAt} />}
          />
        );
      })}
    </Wrap>
  );
}
