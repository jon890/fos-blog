import { getRepositories } from "@/infra/db/repositories";
import type { PostData } from "@/infra/db/types";
import { env } from "@/env";
import { isBuildPrerender } from "@/lib/build-prerender";
import { CategoryList } from "@/components/CategoryList";
import { PostCard } from "@/components/PostCard";
import { SeriesCard } from "@/components/SeriesCard";
import { SectionCTAButton } from "@/components/SectionCTAButton";
import { WebsiteJsonLd } from "@/components/JsonLd";
import { HomeHero } from "@/components/HomeHero";
import { ArrowRight, Flame, Layers } from "lucide-react";
import Link from "next/link";
import type { Metadata } from "next";
import { OG_WIDTH, OG_HEIGHT } from "@/lib/og";
import { SITE } from "@/lib/site";
import { metadata as blogMetadata } from "./layout";

const siteUrl = env.NEXT_PUBLIC_SITE_URL;

// ISR - 60초마다 페이지 재생성
export const revalidate = 60;

export const metadata: Metadata = {
  openGraph: {
    ...blogMetadata.openGraph,
    images: [{
      url: `${siteUrl}/opengraph-image`,
      width: OG_WIDTH,
      height: OG_HEIGHT,
      type: "image/png",
      alt: SITE.title,
    }],
  },
};

async function getPopularPosts(
  limit: number
): Promise<Array<PostData & { visitCount: number }>> {
  const { visit, post } = getRepositories();
  const popularPaths = await visit.getPopularPostPathsOffset({ limit: limit * 3, offset: 0 });
  if (popularPaths.length === 0) return [];
  const paths = popularPaths.map((p) => p.path);
  const postDataList = await post.getPostsByPaths(paths);
  const visitMap = new Map(popularPaths.map((p) => [p.path, p.visitCount]));
  return postDataList
    .map((p) => ({ ...p, visitCount: visitMap.get(p.path) ?? 0 }))
    .sort((a, b) => b.visitCount - a.visitCount)
    .slice(0, limit);
}

export default async function HomePage() {
  if (isBuildPrerender()) return null;

  const { category, post, visit } = getRepositories();
  const [categories, recentPosts, popularPosts, postCountTotal, seriesCount, seriesList] = await Promise.all([
    category.getCategories(),
    post.getRecentPosts(6),
    getPopularPosts(6),
    post.getActivePostCount(),
    post.countSeries(),
    post.getAllSeries(4),
  ]);
  const visitCounts = await visit.getPostVisitCounts(recentPosts.map((p) => p.path));

  const categoryCount = categories.length;
  const subscriberCount: number | null = null;

  return (
    <>
      <WebsiteJsonLd
        url={siteUrl}
        name="FOS Study"
        description="개발 공부 기록을 정리하는 블로그입니다. AI, 알고리즘, 아키텍처, 데이터베이스, DevOps 등 다양한 주제를 다룹니다."
      />
      <HomeHero
        postCount={postCountTotal}
        categoryCount={categoryCount}
        seriesCount={seriesCount}
        subscriberCount={subscriberCount}
      />
      <main className="container mx-auto px-4 py-12 md:py-16">
        {/* Popular Posts Section */}
        {popularPosts.length > 0 && (
          <section className="mb-8 md:mb-16">
            <div className="flex items-center gap-2 mb-4 md:mb-8">
              <Flame className="w-6 h-6 text-orange-500" />
              <h2 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
                인기 글
              </h2>
            </div>
            <div className="space-y-4">
              {popularPosts.map((post) => (
                <PostCard
                  key={post.path}
                  post={post}
                  variant="row"
                  viewCount={post.visitCount}
                />
              ))}
            </div>
            <SectionCTAButton href="/posts/popular" label="인기 글 더 보기" />
          </section>
        )}

        {/* Series Section */}
        {seriesList.length > 0 && (
          <section className="mb-8 md:mb-16">
            <div className="flex items-center gap-2 mb-4 md:mb-8">
              <Layers className="w-6 h-6 text-[var(--color-brand-400)]" />
              <h2 className="text-2xl md:text-3xl font-bold text-gray-900 dark:text-white">
                시리즈
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {seriesList.map((s) => (
                <SeriesCard key={s.name} series={s} />
              ))}
            </div>
            <SectionCTAButton href="/series" label="시리즈 더 보기" />
          </section>
        )}

        {/* Recent Posts Section */}
        <section className="mb-8 md:mb-16">
          <div className="flex items-center justify-between mb-4 md:mb-8">
            <h2 className="text-xl md:text-3xl font-bold text-gray-900 dark:text-white">
              최근 글
            </h2>
          </div>
          {recentPosts.length > 0 ? (
            <>
              <div className="space-y-6">
                <PostCard
                  post={recentPosts[0]}
                  variant="featured"
                  viewCount={visitCounts[recentPosts[0].path] ?? 0}
                  preloadThumbnail
                />
                {recentPosts.length > 1 && (
                  <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {recentPosts.slice(1).map((post) => (
                      <PostCard
                        key={post.path}
                        post={post}
                        variant="grid"
                        viewCount={visitCounts[post.path] ?? 0}
                      />
                    ))}
                  </div>
                )}
              </div>
              <SectionCTAButton href="/posts/latest" label="최신 글 더 보기" />
            </>
          ) : (
            <div className="text-center py-12 text-gray-500 dark:text-gray-400">
              <p>아직 등록된 글이 없습니다.</p>
            </div>
          )}
        </section>

        {/* Categories Section */}
        {categories.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-4 md:mb-8">
              <h2 className="text-xl md:text-3xl font-bold text-gray-900 dark:text-white">
                카테고리
              </h2>
              <Link
                href="/categories"
                className="flex items-center gap-2 text-blue-600 dark:text-blue-400 hover:underline text-sm font-medium"
              >
                모두 보기
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
            <CategoryList categories={categories.slice(0, 9)} />
          </section>
        )}
      </main>
    </>
  );
}
