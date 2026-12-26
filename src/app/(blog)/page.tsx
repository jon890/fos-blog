import type { Metadata } from "next";
import { describePostIndex } from "@/components/hall/hero/post-index";
import { HomeAside } from "@/components/home/HomeAside";
import { HomeHero, type RelatedPosts } from "@/components/home/HomeHero";
import { sortByVisits, toHeroPosts, toHeroTopics } from "@/components/home/home-posts";
import { RecentPosts } from "@/components/home/RecentPosts";
import { SeriesGrid } from "@/components/home/SeriesGrid";
import { WebsiteJsonLd } from "@/components/JsonLd";
import { listTopics, postHref } from "@/components/lists/archive";
import { Wrap } from "@/components/ui/wrap";
import { VisitReporter } from "@/components/VisitReporter";
import { env } from "@/env";
import { getRepositories } from "@/infra/db/repositories";
import { isBuildPrerender } from "@/lib/build-prerender";
import { OG_WIDTH, OG_HEIGHT } from "@/lib/og";
import { SITE } from "@/lib/site";
import { metadata as blogMetadata } from "./layout";

const siteUrl = env.NEXT_PUBLIC_SITE_URL;

const RECENT_COUNT = 8;
const POPULAR_COUNT = 7;
const SERIES_COUNT = 6;

/** 첫 화면의 그림을 다룬 글. 글이 없어지면 그 줄만 빠진다. */
const RELATED_PATHS = {
  pile: "kafka/log-as-unifying-abstraction.md",
  queue: "database/connection-pool-saturation-thread-pool-isolation.md",
} as const;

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

async function loadHome() {
  const { post, visit } = getRepositories();
  const [posts, visitedPageCount, series] = await Promise.all([
    post.getAllPostsForList(),
    visit.getPopularPostPathsTotal(),
    post.getAllSeries(SERIES_COUNT),
  ]);
  const recentPaths = posts.slice(0, RECENT_COUNT).map(({ path }) => path);
  const [recentPosts, visitedPages] = await Promise.all([
    post.getPostsByPaths(recentPaths),
    visit.getPopularPostPathsOffset({ limit: visitedPageCount, offset: 0 }),
  ]);

  return {
    posts,
    recentPosts: recentPosts.sort((a, b) => recentPaths.indexOf(a.path) - recentPaths.indexOf(b.path)),
    series,
    visits: new Map(visitedPages.map(({ path, visitCount }) => [path, visitCount])),
  };
}

export default async function HomePage() {
  if (isBuildPrerender()) return null;

  const { posts, recentPosts, series, visits } = await loadHome();
  const postsByVisits = sortByVisits(posts, visits);
  const topics = listTopics(posts);
  const related: RelatedPosts = {};
  for (const scene of ["pile", "queue"] as const) {
    const found = posts.find(({ path }) => path === RELATED_PATHS[scene]);
    if (found) related[scene] = { title: found.title, href: postHref(found.path) };
  }

  return (
    <>
      <VisitReporter pathname="/" />
      <WebsiteJsonLd
        url={siteUrl}
        name="FOS Study"
        description={SITE.description}
      />
      <HomeHero
        posts={toHeroPosts(postsByVisits)}
        topics={toHeroTopics(topics)}
        depth={describePostIndex(posts.length).depth}
        related={related}
      />
      <Wrap className="grid grid-cols-[minmax(0,1fr)_300px] gap-x-[88px] pt-[76px] narrow:grid-cols-1 phone:pt-[52px]">
        <RecentPosts posts={recentPosts} totalCount={posts.length} />
        <HomeAside
          popularPosts={postsByVisits.slice(0, POPULAR_COUNT).filter(({ path }) => visits.has(path))}
          topics={topics}
        />
      </Wrap>
      <SeriesGrid series={series} />
    </>
  );
}
