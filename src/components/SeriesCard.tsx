import Link from "next/link";

import type { SeriesInfo } from "@/infra/db/types";
import { getTopic } from "@/lib/category-meta";
import { seriesHref } from "@/lib/path-utils";
import { getSeriesDescription } from "@/lib/site";
import { CoverArt } from "./hall/CoverArt";

interface SeriesCardProps {
  series: SeriesInfo;
}

/** 시리즈 하나. 그림은 첫 글의 그림이다. */
export function SeriesCard({ series }: SeriesCardProps) {
  const { firstPost, name, postCount } = series;
  const { color, scene } = getTopic(firstPost.category);
  const description = getSeriesDescription(name);

  return (
    <Link href={seriesHref(name)} className="group block">
      <CoverArt title={firstPost.title} path={firstPost.path} background={color} topicScene={scene} />
      <h3 className="mt-4 text-[21px] leading-[1.46] decoration-amber decoration-2 underline-offset-[6px] group-hover:underline">
        {name}
      </h3>
      {description && <p className="mt-2 text-[16px] leading-[1.65] text-mut">{description}</p>}
      <p className="mt-2 text-[15px] font-semibold">모두 {postCount}편</p>
    </Link>
  );
}
