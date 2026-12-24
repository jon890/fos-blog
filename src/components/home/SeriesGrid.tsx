import Link from "next/link";
import { SectionTitle } from "@/components/ui/section-title";
import { Wrap } from "@/components/ui/wrap";
import type { SeriesInfo } from "@/infra/db/types";
import { seriesHref } from "@/lib/path-utils";
import { getSeriesDescription } from "@/lib/site";
import { HOME_COPY } from "./copy";
import { HOVER_TITLE_CLASS } from "./link-styles";
import { PostArt } from "./PostArt";

interface SeriesGridProps {
  series: readonly SeriesInfo[];
  /** 시리즈 첫 글의 대표 그림. 경로로 찾는다. */
  thumbnails: ReadonlyMap<string, string | null | undefined>;
}

export function SeriesGrid({ series, thumbnails }: SeriesGridProps) {
  if (series.length === 0) return null;
  return (
    <Wrap as="section" className="pt-24">
      <SectionTitle>{HOME_COPY.series.title}</SectionTitle>
      <div className="mt-[22px] grid grid-cols-3 gap-x-9 gap-y-11 tablet:grid-cols-2 phone:grid-cols-1">
        {series.map(({ name, postCount, firstPost }) => {
          const description = getSeriesDescription(name);
          return (
            <Link key={name} href={seriesHref(name)} className="group block">
              <PostArt
                post={{ ...firstPost, thumbnailUrl: thumbnails.get(firstPost.path) }}
                sizes="(max-width: 600px) 100vw, (max-width: 899px) 50vw, 376px"
                className="aspect-[1.75] w-full"
              />
              <h3 className={`mt-4 text-[21px] leading-[1.46] ${HOVER_TITLE_CLASS}`}>{name}</h3>
              {description && <p className="mt-2 text-[16px] leading-[1.65] text-mut">{description}</p>}
              <p className="mt-2 text-[15px] font-semibold">{HOME_COPY.series.count(postCount)}</p>
            </Link>
          );
        })}
      </div>
    </Wrap>
  );
}
