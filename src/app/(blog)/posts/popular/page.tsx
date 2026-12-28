import { env } from "@/env";
import { getRepositories } from "@/infra/db/repositories";
import { isBuildPrerender } from "@/lib/build-prerender";
import { isNewPost } from "@/lib/new-post";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import { PAGES } from "@/lib/site";
import { PostsInfiniteList, type PostItem } from "@/components/PostsInfiniteList";
import { BackToTopButton } from "@/components/BackToTopButton";
import { ListHeading } from "@/components/lists/ListHeading";
import { Wrap } from "@/components/ui/wrap";

const INITIAL_LIMIT = DEFAULT_PAGE_SIZE;

export const revalidate = 600;

export const metadata = {
  title: PAGES.popular.title,
  description: PAGES.popular.description,
  robots: { index: false, follow: true },
  alternates: { canonical: `${env.NEXT_PUBLIC_SITE_URL}/posts/popular` },
};

export default async function PostsPopularPage() {
  if (isBuildPrerender()) return null;

  const { post, visit } = getRepositories();
  const [pathRows, total] = await Promise.all([
    visit.getPopularPostPathsOffset({ limit: INITIAL_LIMIT, offset: 0 }),
    visit.getPopularPostPathsTotal(),
  ]);

  const paths = pathRows.map((r) => r.path);
  const postDataList = await post.getPostsByPaths(paths);

  const postMap = new Map(postDataList.map((p) => [p.path, p]));
  const visitCountMap = new Map(pathRows.map((r) => [r.path, r.visitCount]));

  const initialItems: PostItem[] = paths
    .map((path) => {
      const postData = postMap.get(path);
      if (!postData) return null;
      return {
        ...postData,
        visitCount: visitCountMap.get(path) ?? 0,
        isNew: isNewPost(postData.createdAt),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const initialOffset = pathRows.length;
  const initialHasMore = pathRows.length < total;

  return (
    <Wrap className="pt-16 phone:pt-10">
      <header className="mb-10">
        <ListHeading title={PAGES.popular.title} description={PAGES.popular.description} />
      </header>
      <PostsInfiniteList
        initialItems={initialItems}
        initialOffset={initialOffset}
        initialHasMore={initialHasMore}
      />
      <BackToTopButton variant="floating" />
    </Wrap>
  );
}
