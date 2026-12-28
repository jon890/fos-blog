import type { Metadata } from "next";
import { MissingPage } from "@/app/missing-page";
import { env } from "@/env";
import { getRepositories } from "@/infra/db/repositories";
import { postHref } from "@/components/lists/archive";
import { ListHeading } from "@/components/lists/ListHeading";
import { PostLine } from "@/components/ui/post-line";
import { Wrap } from "@/components/ui/wrap";
import { getTopic } from "@/lib/category-meta";
import logger from "@/lib/logger";
import { decodePathSegment } from "@/lib/path-utils";
import { getSeriesDescription } from "@/lib/site";

const log = logger.child({ module: "app/series/[name]" });
const siteUrl = env.NEXT_PUBLIC_SITE_URL;

export const revalidate = 300;

interface Props {
  params: Promise<{ name: string }>;
}

// 빈 목록이라도 선언해야 ISR 로 동작한다.
// 없으면 요청마다 스트리밍해 loading 화면이 200 을 먼저 보내고, 없는 시리즈도 200 이 된다.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  const series = decodePathSegment(name);
  const url = `${siteUrl}/series/${encodeURIComponent(series)}`;

  // 시리즈 이름은 임의 문자열이라 존재 여부를 확인하지 않으면
  // 아무 값이나 넣은 URL 이 모두 색인 허용 페이지가 된다.
  // 조회가 실패했을 때는 noindex 를 붙이지 않는다 —
  // 글이 멀쩡히 있는 시리즈가 DB 장애로 색인에서 빠지는 편이 더 나쁘다.
  let empty = false;
  try {
    empty = (await getRepositories().post.getPostsBySeries(series)).length === 0;
  } catch (error) {
    log.warn(
      { err: error instanceof Error ? error : new Error(String(error)), series },
      "시리즈 메타데이터 생성 실패",
    );
  }

  const description = getSeriesDescription(series) ?? `${series} 시리즈 글 모음`;

  return {
    title: `시리즈: ${series}`,
    description,
    alternates: empty ? null : { canonical: url },
    openGraph: {
      title: `시리즈: ${series}`,
      description,
      url,
      type: "website",
    },
    ...(empty && { robots: { index: false, follow: false } }),
  };
}

export default async function SeriesPage({ params }: Props) {
  const { name } = await params;
  const series = decodePathSegment(name);
  const { post } = getRepositories();
  const seriesPosts = await post.getPostsBySeries(series);
  if (seriesPosts.length === 0) return <MissingPage />;

  return (
    <Wrap className="pt-16 phone:pt-10">
      <header className="mb-10">
        <ListHeading title={series} description={getSeriesDescription(series)} />
        <p className="mt-2.5 text-[16px] font-semibold">모두 {seriesPosts.length}편</p>
      </header>
      <ol className="border-t-2 border-ink">
        {seriesPosts.map((p, i) => (
          <li key={p.path}>
            <PostLine href={postHref(p.path)} title={p.title} lead={i + 1} label={getTopic(p.category).name} />
          </li>
        ))}
      </ol>
    </Wrap>
  );
}
