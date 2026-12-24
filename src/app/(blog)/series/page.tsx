import type { Metadata } from "next";
import { getRepositories } from "@/infra/db/repositories";
import { isBuildPrerender } from "@/lib/build-prerender";
import { PostsListSubHero } from "@/components/PostsListSubHero";
import { SeriesCard } from "@/components/SeriesCard";
import { env } from "@/env";
import { PAGES, shareTitle } from "@/lib/site";

const siteUrl = env.NEXT_PUBLIC_SITE_URL;

export const revalidate = 300;

export const metadata: Metadata = {
  title: PAGES.series.title,
  description: PAGES.series.description,
  alternates: { canonical: `${siteUrl}/series` },
  openGraph: {
    title: shareTitle(PAGES.series.title),
    description: PAGES.series.description,
    url: `${siteUrl}/series`,
    type: "website",
  },
};

export default async function SeriesIndexPage() {
  if (isBuildPrerender()) return null;

  const { post } = getRepositories();
  const seriesList = await post.getAllSeries();

  return (
    <div className="container mx-auto max-w-[1180px] px-4">
      <PostsListSubHero
        eyebrow="SERIES"
        title="시리즈"
        meta={`${seriesList.length} SERIES`}
      />
      {seriesList.length === 0 ? (
        <div className="py-16 text-center text-[var(--color-fg-muted)]">
          아직 등록된 시리즈가 없습니다.
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-6 pb-16 md:grid-cols-2">
          {seriesList.map((s) => (
            <li key={s.name}>
              <SeriesCard series={s} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
