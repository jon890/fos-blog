import type { Metadata } from "next";
import { getRepositories } from "@/infra/db/repositories";
import { isBuildPrerender } from "@/lib/build-prerender";
import { ListHeading } from "@/components/lists/ListHeading";
import { SeriesCard } from "@/components/SeriesCard";
import { Wrap } from "@/components/ui/wrap";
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
    <Wrap className="pt-16 phone:pt-10">
      <header className="mb-10">
        <ListHeading title={PAGES.series.title} description={PAGES.series.description} />
      </header>
      {seriesList.length === 0 ? (
        <p className="py-10 text-mut">아직 등록된 시리즈가 없습니다.</p>
      ) : (
        <ul className="grid grid-cols-3 gap-x-9 gap-y-11 tablet:grid-cols-2 phone:grid-cols-1">
          {seriesList.map((s) => (
            <li key={s.name}>
              <SeriesCard series={s} />
            </li>
          ))}
        </ul>
      )}
    </Wrap>
  );
}
