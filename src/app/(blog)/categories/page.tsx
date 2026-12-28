import { getRepositories } from "@/infra/db/repositories";
import { ETC_HREF, ETC_SECTION_ID, listEtcFolders, listTopics } from "@/components/lists/archive";
import { ListHeading } from "@/components/lists/ListHeading";
import { TopicRow } from "@/components/lists/TopicRow";
import { SectionTitle } from "@/components/ui/section-title";
import { Wrap } from "@/components/ui/wrap";
import { TOPICS } from "@/lib/category-meta";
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
    images: [
      {
        url: `${siteUrl}/categories/opengraph-image`,
        width: OG_WIDTH,
        height: OG_HEIGHT,
        type: "image/png",
        alt: shareTitle(PAGES.topics.title),
      },
    ],
  },
};

export default async function CategoriesPage() {
  if (isBuildPrerender()) return null;

  const posts = await getRepositories().post.getAllPostsForList();
  const topics = listTopics(posts).filter(({ href }) => href !== ETC_HREF);
  const etcFolders = listEtcFolders(posts);

  return (
    <Wrap className="pt-16 phone:pt-10">
      <header className="mb-10">
        <ListHeading title={PAGES.topics.title} description={PAGES.topics.description} />
      </header>
      {posts.length === 0 && <p className="py-10 text-mut">아직 등록된 글이 없습니다.</p>}
      {topics.length > 0 && (
        <ul className="border-t-2 border-ink">
          {topics.map(({ key, name, color, href, count }) => (
            <li key={key}>
              <TopicRow name={name} color={color} href={href} count={count} description={TOPICS[key].description} />
            </li>
          ))}
        </ul>
      )}
      {etcFolders.length > 0 && (
        <section id={ETC_SECTION_ID} className="scroll-mt-[var(--stuck-head)] pt-20">
          <SectionTitle>{TOPICS.etc.name}</SectionTitle>
          <p className="mb-7 text-mut">{TOPICS.etc.description}</p>
          <ul className="border-t-2 border-ink">
            {etcFolders.map(({ name, href, count }) => (
              <li key={href}>
                <TopicRow name={name} color={TOPICS.etc.color} href={href} count={count} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </Wrap>
  );
}
