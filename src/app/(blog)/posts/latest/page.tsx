import { listTopics, toArchivePost } from "@/components/lists/archive";
import { ListHeading } from "@/components/lists/ListHeading";
import { PostArchive } from "@/components/lists/PostArchive";
import { env } from "@/env";
import { getRepositories } from "@/infra/db/repositories";
import { isBuildPrerender } from "@/lib/build-prerender";
import { PAGES } from "@/lib/site";

export const revalidate = 60;

export const metadata = {
  title: PAGES.latest.title,
  description: PAGES.latest.description,
  robots: { index: false, follow: true },
  alternates: { canonical: `${env.NEXT_PUBLIC_SITE_URL}/posts/latest` },
};

export default async function PostsLatestPage() {
  if (isBuildPrerender()) return null;

  const posts = await getRepositories().post.getAllPostsForList();

  return (
    <PostArchive
      heading={
        <ListHeading
          title="모든 글"
          description="최근에 쓴 글부터 달별로 모았습니다. 주제를 고르거나 낱말로 찾을 수 있습니다."
        />
      }
      posts={posts.map(toArchivePost)}
      topics={listTopics(posts)}
      total={posts.length}
      current="all"
    />
  );
}
