import type { Metadata } from "next";
import { MissingPage } from "@/app/missing-page";
import { env } from "@/env";
import { getRepositories } from "@/infra/db/repositories";
import { toArchivePost } from "@/components/lists/archive";
import { ListHeading } from "@/components/lists/ListHeading";
import { MonthlyPosts } from "@/components/lists/MonthlyPosts";
import { Wrap } from "@/components/ui/wrap";
import logger from "@/lib/logger";
import { isTagIndexable } from "@/lib/category-index-policy";
import { decodePathSegment, tagHref } from "@/lib/path-utils";

const log = logger.child({ module: "app/tag/[name]" });
const siteUrl = env.NEXT_PUBLIC_SITE_URL;

export const revalidate = 300;

interface Props {
  params: Promise<{ name: string }>;
}

// 빈 목록이라도 선언해야 ISR 로 동작한다.
// 없으면 요청마다 스트리밍해 loading 화면이 200 을 먼저 보내고, 없는 태그도 200 이 된다.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { name } = await params;
  const tag = decodePathSegment(name);

  // 태그 이름은 임의 문자열이라 존재 여부를 확인하지 않으면
  // 아무 값이나 넣은 URL 이 모두 색인 허용 페이지가 된다.
  // 조회가 실패했을 때는 noindex 를 붙이지 않는다 —
  // 글이 멀쩡히 있는 태그가 DB 장애로 색인에서 빠지는 편이 더 나쁘다.
  let total: number | null = null;
  try {
    total = await getRepositories().post.countPostsByTag(tag);
  } catch (error) {
    log.warn(
      { err: error instanceof Error ? error : new Error(String(error)), tag },
      "태그 메타데이터 생성 실패",
    );
  }

  return {
    title: `#${tag}`,
    description: `${tag} 태그가 달린 글 모음`,
    alternates: total === 0 ? null : { canonical: `${siteUrl}${tagHref(tag)}` },
    ...(total !== null && !isTagIndexable(total) && { robots: { index: false, follow: total > 0 } }),
  };
}

export default async function TagPage({ params }: Props) {
  const { name } = await params;
  const tag = decodePathSegment(name);
  const posts = await getRepositories().post.getPostsByTag(tag);
  if (posts.length === 0) return <MissingPage />;

  return (
    <Wrap className="pt-16 phone:pt-10">
      <header className="mb-10">
        <ListHeading title={`#${tag}`} description={`이 태그가 달린 글 ${posts.length}편`} />
      </header>
      <MonthlyPosts posts={posts.map(toArchivePost)} />
    </Wrap>
  );
}
