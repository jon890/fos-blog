import type { Metadata } from "next";
import { describePostIndex } from "@/components/hall/hero/post-index";
import { HomeAside } from "@/components/home/HomeAside";
import { HomeHero, type RelatedPosts } from "@/components/home/HomeHero";
import { countTopics, postHref, sortByVisits, toHeroPosts, toHeroTopics } from "@/components/home/home-posts";
import { RecentPosts } from "@/components/home/RecentPosts";
import { SeriesGrid } from "@/components/home/SeriesGrid";
import { WebsiteJsonLd } from "@/components/JsonLd";
import { Wrap } from "@/components/ui/wrap";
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
  const [postCount, visitedPageCount, series] = await Promise.all([
    post.getActivePostCount(),
    visit.getPopularPostPathsTotal(),
    post.getAllSeries(SERIES_COUNT),
  ]);
  const [posts, visitedPages] = await Promise.all([
    post.getRecentActiveLite({ limit: postCount }),
    visit.getPopularPostPathsOffset({ limit: visitedPageCount, offset: 0 }),
  ]);
  const recentPosts = posts.slice(0, RECENT_COUNT);
  const withThumbnail = await post.getPostsByPaths([
    ...new Set([...recentPosts, ...series.map(({ firstPost }) => firstPost)].map(({ path }) => path)),
  ]);

  return {
    posts,
    recentPosts,
    series,
    visits: new Map(visitedPages.map(({ path, visitCount }) => [path, visitCount])),
    thumbnails: new Map(withThumbnail.map(({ path, thumbnailUrl }) => [path, thumbnailUrl])),
  };
}

export default async function HomePage() {
  if (isBuildPrerender()) return null;

  const { posts, recentPosts, series, visits, thumbnails } = await loadHome();
  const postsByVisits = sortByVisits(posts, visits);
  const topics = countTopics(posts);
  const related: RelatedPosts = {};
  for (const scene of ["pile", "queue"] as const) {
    const found = posts.find(({ path }) => path === RELATED_PATHS[scene]);
    if (found) related[scene] = { title: found.title, href: postHref(found.path) };
  }

  return (
    <>
      <WebsiteJsonLd
        url={siteUrl}
        name="FOS Study"
        description="개발 공부 기록을 정리하는 블로그입니다. AI, 알고리즘, 아키텍처, 데이터베이스, DevOps 등 다양한 주제를 다룹니다."
      />
      <HomeHero
        posts={toHeroPosts(postsByVisits)}
        topics={toHeroTopics(topics)}
        depth={describePostIndex(posts.length).depth}
        related={related}
      />
      <Wrap className="grid grid-cols-[minmax(0,1fr)_300px] gap-x-[88px] pt-[76px] narrow:grid-cols-1 phone:pt-[52px]">
        <RecentPosts
          posts={recentPosts.map((post) => ({ ...post, thumbnailUrl: thumbnails.get(post.path) }))}
          totalCount={posts.length}
        />
        <HomeAside
          popularPosts={postsByVisits.slice(0, POPULAR_COUNT).filter(({ path }) => visits.has(path))}
          topics={topics}
        />
      </Wrap>
      <SeriesGrid series={series} thumbnails={thumbnails} />
    </>
  );
}
