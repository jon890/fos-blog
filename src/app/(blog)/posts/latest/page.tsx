import { getRepositories } from "@/infra/db/repositories";
import { isBuildPrerender } from "@/lib/build-prerender";
import { DEFAULT_PAGE_SIZE } from "@/lib/pagination";
import { PAGES } from "@/lib/site";
import { PostsInfiniteList, type PostItem } from "@/components/PostsInfiniteList";
import { BackToTopButton } from "@/components/BackToTopButton";
import { PostsListSubHero } from "@/components/PostsListSubHero";

const INITIAL_LIMIT = DEFAULT_PAGE_SIZE;

export const revalidate = 60;

export const metadata = {
  title: PAGES.latest.title,
  description: PAGES.latest.description,
  robots: { index: false, follow: true },
};

export default async function PostsLatestPage() {
  if (isBuildPrerender()) return null;

  const { post, visit } = getRepositories();
  const rows = await post.getRecentPostsCursor({ limit: INITIAL_LIMIT });
  const visitCounts = await visit.getPostVisitCounts(rows.map((r) => r.path));

  const last = rows[rows.length - 1];
  const initialNextCursor =
    rows.length === INITIAL_LIMIT && last
      ? `${last.updatedAt.toISOString()}:${last.id}`
      : null;

  const initialItems: PostItem[] = rows.map(({ updatedAt: _u, id: _i, ...rest }) => ({
    ...rest,
    visitCount: visitCounts[rest.path] ?? 0,
  }));

  return (
    <div className="container mx-auto px-4 max-w-[1180px]">
      <PostsListSubHero eyebrow="INDEX · LATEST" title="최신 글" meta="업데이트 순" />

      <PostsInfiniteList
        mode="latest"
        initialItems={initialItems}
        initialNextCursor={initialNextCursor}
      />

      <BackToTopButton variant="floating" />
    </div>
  );
}
