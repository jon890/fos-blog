import { cache } from "react";
import { getRepositories } from "@/infra/db/repositories";
import {
  decodePathSegment,
  normalizeCategoryPathSegments,
} from "@/lib/path-utils";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { BreadcrumbJsonLd } from "@/components/JsonLd";
import { Breadcrumb } from "@/components/Breadcrumb";
import { CategoryDetailSubHero } from "@/components/CategoryDetailSubHero";
import { CategoriesSection } from "@/components/CategoriesSection";
import { SubfolderCard } from "@/components/SubfolderCard";
import { PostCard } from "@/components/PostCard";
import { ReadmeFrame } from "@/components/ReadmeFrame";
import { notFound } from "next/navigation";
import { Metadata } from "next";
import { env } from "@/env";
import logger from "@/lib/logger";
import { isCategoryIndexable } from "@/lib/category-index-policy";
import { getTopic, topicKeyOf } from "@/lib/category-meta";
import { shareTitle } from "@/lib/site";
import { parseFrontMatter, stripLeadingH1 } from "@/lib/markdown";
import { createGlossaryService } from "@/services";

const log = logger.child({ module: "app/category/[...path]" });
const siteUrl = env.NEXT_PUBLIC_SITE_URL;

// ISR - 60초마다 페이지 재생성
export const revalidate = 60;

interface FolderPageProps {
  params: Promise<{
    path: string[];
  }>;
}

type CrossCategoryPosts = Awaited<
  ReturnType<ReturnType<typeof getRepositories>["post"]["getCrossCategoryPosts"]>
>;

// 조회 실패를 빈 폴더로 바꾸지 않고 던진다. 바꾸면 살아 있는 카테고리가 404 로 캐시된다.
const getCachedFolderPage = cache(async (folderPath: string) => {
  const { folder, post } = getRepositories();
  const { folders, posts, readme } = await folder.getFolderContents(folderPath);
  const hasOwnContent = folders.length > 0 || posts.length > 0 || Boolean(readme);

  let crossPosts: CrossCategoryPosts = [];
  try {
    crossPosts = await post.getCrossCategoryPosts(folderPath);
  } catch (error) {
    // 폴더 자체의 내용이 없으면 교차 글만 있는 카테고리인지 없는 카테고리인지 알 수 없다.
    if (!hasOwnContent) throw error;
    log.warn(
      { err: error instanceof Error ? error : new Error(String(error)) },
      "getCrossCategoryPosts 실패 — cross-post 없이 렌더",
    );
  }

  return {
    folders,
    posts,
    readme,
    mergedPosts: mergePostsByPath(posts, crossPosts),
    exists: hasOwnContent || crossPosts.length > 0,
  };
});

function mergePostsByPath(posts: CrossCategoryPosts, crossPosts: CrossCategoryPosts): CrossCategoryPosts {
  const seen = new Set(posts.map((p) => p.path));
  return [...posts, ...crossPosts.filter((p) => !seen.has(p.path))];
}

export async function generateMetadata({
  params,
}: FolderPageProps): Promise<Metadata> {
  const resolvedParams = await params;
  const pathSegments = resolvedParams.path.map(decodePathSegment);
  const currentFolder = pathSegments[pathSegments.length - 1];
  const folderPath = pathSegments.join("/");

  const { posts, readme, exists } = await getCachedFolderPage(folderPath);

  if (!exists) {
    return {
      title: "카테고리를 찾을 수 없습니다 | FOS Study",
      robots: { index: false, follow: false },
    };
  }

  const canonicalUrl = `${siteUrl}/category/${normalizeCategoryPathSegments(
    pathSegments,
  )
    .map(encodeURIComponent)
    .join("/")}`;
  // 주제의 첫 화면만 주제 이름과 설명을 쓴다. 하위 폴더와 "그 밖의 글" 에 묶인 폴더는 폴더 이름으로 보인다.
  const topic =
    pathSegments.length === 1 && topicKeyOf(currentFolder) !== "etc" ? getTopic(currentFolder) : null;
  const title = topic?.name ?? currentFolder;
  const description =
    topic?.description ?? `${pathSegments.join(" > ")} 폴더의 모든 글을 확인하세요.`;
  const indexable = isCategoryIndexable({
    readmeLength: new TextEncoder().encode(readme ?? "").byteLength,
    directPostCount: posts.length,
  });

  return {
    title,
    description,
    ...(!indexable && { robots: { index: false, follow: true } }),
    alternates: { canonical: canonicalUrl },
    openGraph: {
      title: shareTitle(title),
      description,
      url: canonicalUrl,
      type: "website",
      images: [
        {
          url: `${siteUrl}/api/og/category/${pathSegments.map(encodeURIComponent).join("/")}`,
          width: 1200,
          height: 630,
          alt: shareTitle(title),
        },
      ],
    },
  };
}

// 이미지는 DB 없이 빌드해 경로를 미리 알 수 없다. 빈 목록이라도 선언해야 처음 요청할 때 만들고 캐시한다.
export function generateStaticParams() {
  return [];
}

export default async function FolderPage({ params }: FolderPageProps) {
  const resolvedParams = await params;
  const pathSegments = resolvedParams.path.map(decodePathSegment);
  const folderPath = pathSegments.join("/");
  const category = pathSegments[0];
  const currentFolder = pathSegments[pathSegments.length - 1];

  const { folders, readme, mergedPosts, exists } =
    await getCachedFolderPage(folderPath);
  if (!exists) {
    notFound();
  }

  let glossaryTerms: Awaited<
    ReturnType<ReturnType<typeof createGlossaryService>["getMatchableTerms"]>
  > = [];
  if (readme) {
    try {
      glossaryTerms = await createGlossaryService().getMatchableTerms();
    } catch (error) {
      log.warn(
        { err: error instanceof Error ? error : new Error(String(error)) },
        "Glossary 조회 실패 — README를 tooltip 없이 렌더",
      );
    }
  }

  const breadcrumbJsonLdItems = [
    { name: "홈", url: siteUrl },
    ...pathSegments.map((segment, index) => ({
      name: segment,
      url: `${siteUrl}/category/${pathSegments
        .slice(0, index + 1)
        .map(encodeURIComponent)
        .join("/")}`,
    })),
  ];

  const breadcrumbItems = [
    { label: "fos-blog", href: "/" },
    { label: "categories", href: "/categories" },
    ...pathSegments.map((seg, i) => ({
      label: seg,
      href:
        i === pathSegments.length - 1
          ? undefined
          : `/category/${pathSegments.slice(0, i + 1).map(encodeURIComponent).join("/")}`,
    })),
  ];

  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbJsonLdItems} />
      <Breadcrumb items={breadcrumbItems} />
      <CategoryDetailSubHero
        eyebrow={pathSegments.map((s) => s.toUpperCase()).join(" · ")}
        title={currentFolder}
        sublines={[
          ...(folders.length > 0 ? [{ num: folders.length, suffix: "폴더" }] : []),
          ...(mergedPosts.length > 0 ? [{ num: mergedPosts.length, suffix: "글" }] : []),
          `category/${pathSegments.join("/")}`,
        ]}
        categorySlug={category}
      />
      <main className="mx-auto max-w-[1180px] px-8 py-12 pb-20 space-y-14">
        {readme && (
          <CategoriesSection
            idx="README"
            title={`${currentFolder} 시리즈에 대하여`}
            meta="README.md"
          >
            <ReadmeFrame categorySlug={category}>
              <MarkdownRenderer
                content={stripLeadingH1(parseFrontMatter(readme).content)}
                basePath={`${folderPath}/README`}
                glossaryTerms={glossaryTerms}
              />
            </ReadmeFrame>
          </CategoriesSection>
        )}
        {folders.length > 0 && (
          <CategoriesSection
            idx="01"
            title="하위 폴더"
            meta={`${folders.length} folders`}
          >
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {folders.map((f) => (
                <SubfolderCard
                  key={f.path}
                  name={f.name}
                  href={`/category/${f.path.split("/").map(encodeURIComponent).join("/")}`}
                  count={f.count}
                  pathChip={
                    f.path.split("/").length > pathSegments.length + 1
                      ? f.path.split("/").slice(0, -1).join("/")
                      : undefined
                  }
                  categorySlug={category}
                />
              ))}
            </div>
          </CategoriesSection>
        )}
        {mergedPosts.length > 0 && (
          <CategoriesSection
            idx="02"
            title="이 폴더의 글"
            meta={`${mergedPosts.length} posts`}
          >
            <ul className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
              {mergedPosts.map((post, index) => (
                <li key={post.path}>
                  <PostCard
                    post={post}
                    variant="grid"
                    preloadThumbnail={index === 0}
                  />
                </li>
              ))}
            </ul>
          </CategoriesSection>
        )}
      </main>
    </>
  );
}
