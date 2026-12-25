import Link from "next/link";

import type { PostData, SeriesInfo } from "@/infra/db/types";
import { seriesHref } from "@/lib/path-utils";
import { getSeriesDescription } from "@/lib/site";
import { PostArt } from "./lists/PostArt";

interface SeriesCardProps {
  series: SeriesInfo & { firstPost: Pick<PostData, "thumbnailUrl"> };
}

/** 시리즈 하나. 그림은 첫 글의 그림이다. 홈과 시리즈 목록이 함께 쓴다. */
export function SeriesCard({ series }: SeriesCardProps) {
  const { firstPost, name, postCount } = series;
  const description = getSeriesDescription(name);

  return (
    <Link href={seriesHref(name)} className="group block">
      <div className="relative aspect-[1.75] overflow-hidden bg-soft">
        <PostArt
          path={firstPost.path}
          title={firstPost.title}
          thumbnailUrl={firstPost.thumbnailUrl}
          sizes="(max-width: 600px) 100vw, (max-width: 899px) 50vw, 376px"
        />
      </div>
      <h3 className="mt-4 text-[21px] leading-[1.46] decoration-amber decoration-2 underline-offset-[6px] group-hover:underline">
        {name}
      </h3>
      {description && <p className="mt-2 text-[16px] leading-[1.65] text-mut">{description}</p>}
      <p className="mt-2 text-[15px] font-semibold">모두 {postCount}편</p>
    </Link>
  );
}
