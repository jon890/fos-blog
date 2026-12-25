import type { ComponentProps } from "react";
import { SeriesCard } from "@/components/SeriesCard";
import { SectionTitle } from "@/components/ui/section-title";
import { Wrap } from "@/components/ui/wrap";
import { HOME_COPY } from "./copy";

interface SeriesGridProps {
  series: readonly ComponentProps<typeof SeriesCard>["series"][];
}

export function SeriesGrid({ series }: SeriesGridProps) {
  if (series.length === 0) return null;
  return (
    <Wrap as="section" className="pt-24">
      <SectionTitle>{HOME_COPY.series}</SectionTitle>
      <div className="mt-[22px] grid grid-cols-3 gap-x-9 gap-y-11 tablet:grid-cols-2 phone:grid-cols-1">
        {series.map((item) => (
          <SeriesCard key={item.name} series={item} />
        ))}
      </div>
    </Wrap>
  );
}
