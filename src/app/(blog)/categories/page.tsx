import { getRepositories } from "@/infra/db/repositories";
import { Breadcrumb } from "@/components/Breadcrumb";
import { CategoriesSubHero } from "@/components/CategoriesSubHero";
import { CategoryFeatured } from "@/components/CategoryFeatured";
import { CategoryCard } from "@/components/CategoryCard";
import { CategoriesSection } from "@/components/CategoriesSection";
import { parseDate } from "@/lib/date-utils";
import { formatYYYYMMDD } from "@/lib/time";
import { Metadata } from "next";
import { env } from "@/env";
import { PAGES, shareTitle } from "@/lib/site";
import { OG_WIDTH, OG_HEIGHT } from "@/lib/og";
import { isBuildPrerender } from "@/lib/build-prerender";

// ISR - 60초마다 페이지 재생성
export const revalidate = 60;

const siteUrl = env.NEXT_PUBLIC_SITE_URL;

export const metadata: Metadata = {
  title: PAGES.topics.title,
  description: PAGES.topics.description,
  alternates: {
    canonical: `${siteUrl}/categories`,
  },
  openGraph: {
    title: shareTitle(PAGES.topics.title),
    description: PAGES.topics.description,
    url: `${siteUrl}/categories`,
    type: "website",
    // 특수 metadata 파일은 루트 categories에 두어 기존 공개 이미지 URL을 유지한다.
    images: [{
      url: `${siteUrl}/categories/opengraph-image`,
      width: OG_WIDTH,
      height: OG_HEIGHT,
      type: "image/png",
      alt: shareTitle(PAGES.topics.title),
    }],
  },
};

export default async function CategoriesPage() {
  if (isBuildPrerender()) return null;

  const { category } = getRepositories();
  const categories = await category.getCategoriesWithLatest();

  const top3 = categories.slice(0, 3);
  const rest = categories.slice(3);
  const totalCount = categories.reduce((sum, c) => sum + c.count, 0);

  const maxLatestUpdatedAt =
    categories.reduce<Date | null>((max, c) => {
      const d = parseDate(c.latestUpdatedAt);
      if (!d) return max;
      return !max || d > max ? d : max;
    }, null);

  return (
    <>
      <Breadcrumb items={[{ label: "fos-blog", href: "/" }, { label: "categories" }]} />
      <CategoriesSubHero
        eyebrow="INDEX · CATEGORIES"
        title="카테고리"
        sublines={[
          { num: categories.length, suffix: "개 주제" },
          { num: totalCount, suffix: "개의 글" },
          `updated ${formatYYYYMMDD(maxLatestUpdatedAt)}`,
        ]}
      />
      <main className="mx-auto max-w-[1180px] px-8 py-12 pb-20 space-y-14">
        {top3.length > 0 && (
          <CategoriesSection idx="01" title="Most active" meta="top 3 · 카테고리 전체 기준">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {top3.map((c, i) => (
                <CategoryFeatured
                  key={c.slug}
                  category={c}
                  rank={i + 1}
                  latestUpdatedAt={c.latestUpdatedAt}
                />
              ))}
            </div>
          </CategoriesSection>
        )}
        {rest.length > 0 && (
          <CategoriesSection
            idx="02"
            title="All categories"
            meta={`${rest.length} canonical · alphabetical`}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {rest.map((c) => (
                <CategoryCard key={c.slug} category={c} />
              ))}
            </div>
          </CategoriesSection>
        )}
      </main>
    </>
  );
}
