import { getRepositories } from "@/infra/db/repositories";
import { isUnlistedPath } from "@/infra/db/unlisted-posts";
import {
  extractTitle,
  extractDescription,
  getReadingTime,
  generateTableOfContents,
  isPostIndexable,
  parseFrontMatter,
  stripLeadingH1,
} from "@/lib/markdown";
import { InArticleAd } from "@/components/InArticleAd";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { TableOfContents } from "@/components/TableOfContents";
import { ReadingProgressBar } from "@/components/ReadingProgressBar";
import { MobileTocButton } from "@/components/MobileTocButton";
import { ArticleJsonLd, BreadcrumbJsonLd } from "@/components/JsonLd";
import { Comments } from "@/components/Comments";
import { ArticleHeader } from "@/components/ArticleHeader";
import { ArticleFooter } from "@/components/ArticleFooter";
import { RelatedPosts } from "@/components/RelatedPosts";
import { LightboxProvider } from "@/components/lightbox/LightboxProvider";
import { Wrap } from "@/components/ui/wrap";
import { VisitReporter } from "@/components/VisitReporter";
import { MissingPage } from "@/app/missing-page";
import { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { env } from "@/env";
import { createGlossaryService } from "@/services";
import logger from "@/lib/logger";
import { findMovedPost } from "@/lib/moved-posts";
import { decodePathSegment, postHref } from "@/lib/path-utils";
import { AUTHOR, OPEN_GRAPH_COMMON } from "@/lib/site";

const log = logger.child({ module: "app/posts/[...slug]" });
const siteUrl = env.NEXT_PUBLIC_SITE_URL;

// ISR - 60초마다 페이지 재생성
export const revalidate = 60;

const RELATED_POST_COUNT = 3;

// 글이 없을 때의 메타데이터. 상태 코드는 본문의 MissingPage 가 404 로 정한다.
const NOT_FOUND_METADATA: Metadata = {
  title: "글을 찾을 수 없습니다",
  robots: { index: false, follow: false },
  // 비우지 않으면 레이아웃의 canonical 이 남아 없는 주소가 홈을 가리킨다.
  alternates: null,
};

/** 공유 미리보기와 구조화 데이터가 함께 쓰는 대표 이미지의 절대 주소 */
function shareImageUrl(slug: string, thumbnailUrl: string | null | undefined): string {
  return thumbnailUrl || `${siteUrl}/api/og/posts/${slug.split("/").map(encodeURIComponent).join("/")}`;
}

interface PostPageProps {
  params: Promise<{
    slug: string[];
  }>;
}

export async function generateMetadata({ params }: PostPageProps): Promise<Metadata> {
  const resolvedParams = await params;
  const slug = resolvedParams.slug.map(decodePathSegment).join("/");

  try {
    const { post } = getRepositories();
    const data = await post.getPost(slug);

    if (!data) {
      return NOT_FOUND_METADATA;
    }

    const parsed = parseFrontMatter(data.content);
    const { frontMatter } = parsed;
    const title = extractTitle(data.content, frontMatter) || data.post.title;
    const description = extractDescription(data.content, 200, parsed);
    const postUrl = `${siteUrl}/posts/${slug.split("/").map(encodeURIComponent).join("/")}`;
    const publishedTime = data.post.createdAt?.toISOString();
    const modifiedTime = data.post.updatedAt?.toISOString();

    const socialImageUrl = shareImageUrl(slug, data.post.thumbnailUrl);

    return {
      title,
      description,
      alternates: { canonical: postUrl },
      ...(!isPostIndexable(frontMatter) && { robots: { index: false, follow: true } }),
      openGraph: {
        ...OPEN_GRAPH_COMMON,
        title,
        description,
        type: "article",
        url: postUrl,
        ...(publishedTime && { publishedTime }),
        ...(modifiedTime && { modifiedTime }),
        images: data.post.thumbnailUrl
          ? [{ url: socialImageUrl, alt: title }]
          : [{ url: socialImageUrl, width: 1200, height: 630, alt: title }],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [socialImageUrl],
      },
    };
  } catch (error) {
    // 여기서 robots 를 단언하지 않는다.
    // 이 catch 는 조회뿐 아니라 파싱·추출까지 덮으므로,
    // DB 가 잠깐 흔들리는 동안 살아 있는 글이 noindex 로 굳을 수 있다.
    // 프리렌더 캐시의 stale-while-revalidate 가 1년이라 회복도 느리다.
    // "없는 글"은 색인에서 빼야 하지만 "조회 실패"는 아무것도 단언하지 않는 편이 안전하다.
    log.warn({ err: error instanceof Error ? error : new Error(String(error)), slug }, "글 메타데이터 생성 실패");
    return { title: "글을 찾을 수 없습니다" };
  }
}

// 이미지는 DB 없이 빌드해 경로를 미리 알 수 없다. 빈 목록이라도 선언해야 처음 요청할 때 만들고 캐시한다.
export function generateStaticParams() {
  return [];
}

export default async function PostPage({ params }: PostPageProps) {
  const resolvedParams = await params;
  const slug = resolvedParams.slug.map(decodePathSegment).join("/");

  const { post: postRepo, visit } = getRepositories();

  // 조회 실패는 잡지 않고 던진다. 404 로 바꾸면 살아 있는 글이 404 로 캐시된다.
  // 던지면 캐시된 페이지는 그대로 나가고, 캐시가 없을 때만 500 이 나간다.
  const data = await postRepo.getPost(slug);

  if (!data) {
    const movedTo = findMovedPost(slug);
    if (movedTo) permanentRedirect(postHref(movedTo));
    return <MissingPage />;
  }

  const { content, post: postData } = data;
  const parsed = parseFrontMatter(content);
  const { content: contentWithoutFrontmatter, frontMatter } = parsed;
  const stripped = stripLeadingH1(contentWithoutFrontmatter);
  const title = extractTitle(content, frontMatter) || postData.title;
  const readTime = getReadingTime(stripped);
  const tocItems = generateTableOfContents(stripped).filter((i) => i.level === 2 || i.level === 3);

  // seriesOrder == 0 이 valid 한 경우를 위해 != null 사용
  const seriesNeighbors =
    postData.series && postData.seriesOrder != null
      ? await postRepo.getSeriesNeighbors(postData)
      : { prev: null, next: null, order: null, total: 0 };

  const seriesMeta =
    postData.series && seriesNeighbors.order !== null
      ? { name: postData.series, order: seriesNeighbors.order, total: seriesNeighbors.total }
      : null;

  const prevInSeries = seriesNeighbors.prev
    ? { title: seriesNeighbors.prev.title, slug: seriesNeighbors.prev.slug }
    : null;
  const nextInSeries = seriesNeighbors.next
    ? { title: seriesNeighbors.next.title, slug: seriesNeighbors.next.slug }
    : null;

  const [viewCount, relatedPosts] = await Promise.all([
    visit.getVisitCount(postData.path),
    postRepo.getRelatedPosts(postData.path, RELATED_POST_COUNT),
  ]);
  let glossaryTerms: Awaited<ReturnType<ReturnType<typeof createGlossaryService>["getMatchableTerms"]>> = [];
  try {
    glossaryTerms = await createGlossaryService().getMatchableTerms();
  } catch (error) {
    log.warn(
      { err: error instanceof Error ? error : new Error(String(error)) },
      "Glossary 조회 실패 — 본문을 tooltip 없이 렌더",
    );
  }
  const desc = extractDescription(content, 200, parsed);
  // 목록에서 뺀 이력서 글에는 광고를 넣지 않는다.
  const adsenseId = isUnlistedPath(postData.path) ? undefined : env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID;

  const postUrl = `${siteUrl}/posts/${postData.path.split("/").map(encodeURIComponent).join("/")}`;

  const breadcrumbJsonLdItems = [
    { name: "홈", url: siteUrl },
    {
      name: postData.category,
      url: `${siteUrl}/category/${encodeURIComponent(postData.category)}`,
    },
    ...(postData.subcategory
      ? [
          {
            name: postData.subcategory,
            url: `${siteUrl}/category/${encodeURIComponent(
              postData.category,
            )}/${encodeURIComponent(postData.subcategory)}`,
          },
        ]
      : []),
    { name: title, url: postUrl },
  ];

  return (
    <>
      <VisitReporter pathname={postHref(postData.path)} />
      <ReadingProgressBar />
      <ArticleJsonLd
        url={postUrl}
        title={title}
        description={desc}
        datePublished={postData.createdAt?.toISOString()}
        dateModified={postData.updatedAt?.toISOString()}
        authorName={AUTHOR.name}
        authorUrl={AUTHOR.url}
        imageUrl={shareImageUrl(slug, postData.thumbnailUrl)}
      />
      <BreadcrumbJsonLd items={breadcrumbJsonLdItems} />

      <article>
        <ArticleHeader
          path={postData.path}
          category={postData.category}
          title={title}
          createdAt={postData.createdAt ?? null}
          updatedAt={postData.updatedAt ?? null}
          readTimeMinutes={readTime}
          viewCount={viewCount}
          series={seriesMeta}
        />

        <Wrap className="grid grid-cols-[minmax(0,720px)_260px] justify-between gap-x-12 pt-16 narrow:grid-cols-[minmax(0,720px)] narrow:justify-center">
          <div>
            <div className="text-[18px] leading-[1.88] [--bleed:var(--pad)] phone:text-[17px]">
              <LightboxProvider>
                <MarkdownRenderer
                  content={stripped}
                  basePath={slug}
                  glossaryTerms={glossaryTerms}
                  middleSlot={adsenseId && <InArticleAd key={postData.path} clientId={adsenseId} />}
                />
              </LightboxProvider>
            </div>
            <ArticleFooter
              categories={postData.categories?.length ? postData.categories : [postData.category]}
              tags={frontMatter.tags}
              prevInSeries={prevInSeries}
              nextInSeries={nextInSeries}
            />
          </div>
          <aside className="narrow:hidden">
            <TableOfContents toc={tocItems} />
          </aside>
        </Wrap>
      </article>

      <MobileTocButton toc={tocItems} />

      <RelatedPosts category={postData.category} posts={relatedPosts} />

      <Wrap className="pt-[100px]">
        <div className="max-w-[720px] narrow:mx-auto">
          <Comments postSlug={postData.path} />
        </div>
      </Wrap>
    </>
  );
}
