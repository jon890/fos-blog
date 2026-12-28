import { cache } from "react";
import { getRepositories } from "@/infra/db/repositories";
import {
  decodePathSegment,
  normalizeCategoryPathSegments,
} from "@/lib/path-utils";
import { MarkdownRenderer } from "@/components/MarkdownRenderer";
import { BreadcrumbJsonLd } from "@/components/JsonLd";
import {
  listSubfolders,
  listTopics,
  originalFolderPath,
  postsInFolder,
  toArchivePost,
} from "@/components/lists/archive";
import { FolderParents, SubfolderNav } from "@/components/lists/FolderNav";
import { ListHeading } from "@/components/lists/ListHeading";
import { PostArchive } from "@/components/lists/PostArchive";
import { MissingPage } from "@/app/missing-page";
import { Metadata } from "next";
import { env } from "@/env";
import logger from "@/lib/logger";
import { isCategoryIndexable } from "@/lib/category-index-policy";
import { getTopic, topicKeyOf, type Topic } from "@/lib/category-meta";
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

// 조회 실패를 빈 폴더로 바꾸지 않고 던진다. 바꾸면 살아 있는 카테고리가 404 로 캐시된다.
const getCachedFolderPage = cache(async (folderPath: string) => {
  const { folder, post } = getRepositories();
  const { folders, posts, readme } = await folder.getFolderContents(folderPath);
  const hasOwnContent = folders.length > 0 || posts.length > 0 || Boolean(readme);

  let hasCrossPosts = false;
  try {
    hasCrossPosts = (await post.getCrossCategoryPosts(folderPath)).length > 0;
  } catch (error) {
    // 폴더 자체의 내용이 없으면 교차 글만 있는 카테고리인지 없는 카테고리인지 알 수 없다.
    if (!hasOwnContent) throw error;
    log.warn(
      { err: error instanceof Error ? error : new Error(String(error)) },
      "getCrossCategoryPosts 실패, 폴더 자체의 내용으로 화면을 만든다",
    );
  }

  return { posts, readme, exists: hasOwnContent || hasCrossPosts };
});

const getCachedPosts = cache(() => getRepositories().post.getAllPostsForList());

/** 주제의 첫 화면이면 주제 정보, 하위 폴더와 "그 밖의 글" 에 묶인 폴더면 null 이다. null 이면 화면이 폴더 이름을 쓴다. */
function topicOfFirstScreen(pathSegments: string[]): Topic | null {
  const [folder] = pathSegments;
  return pathSegments.length === 1 && topicKeyOf(folder) !== "etc" ? getTopic(folder) : null;
}

export async function generateMetadata({
  params,
}: FolderPageProps): Promise<Metadata> {
  const resolvedParams = await params;
  const pathSegments = resolvedParams.path.map(decodePathSegment);
  const folderPath = pathSegments.join("/");

  const { posts, readme, exists } = await getCachedFolderPage(folderPath);

  if (!exists) {
    return {
      title: "카테고리를 찾을 수 없습니다",
      robots: { index: false, follow: false },
      // 비우지 않으면 레이아웃의 canonical 이 남아 없는 주소가 홈을 가리킨다.
      alternates: null,
    };
  }

  const canonicalUrl = `${siteUrl}/category/${normalizeCategoryPathSegments(
    pathSegments,
  )
    .map(encodeURIComponent)
    .join("/")}`;
  const topic = topicOfFirstScreen(pathSegments);
  const allPosts = await getCachedPosts();
  const folderNames = originalFolderPath(allPosts, folderPath).split("/");
  const title = topic?.name ?? folderNames[folderNames.length - 1];
  const description =
    topic?.description ?? `${folderNames.join(" > ")} 폴더의 모든 글을 확인하세요.`;
  const indexable = isCategoryIndexable({
    readmeLength: new TextEncoder().encode(readme ?? "").byteLength,
    directPostCount: posts.length,
    postContents: await getRepositories().post.getContentsByPaths(
      postsInFolder(allPosts, folderPath).map(({ path }) => path),
    ),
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
          url: `${siteUrl}/api/og/category/${folderNames.map(encodeURIComponent).join("/")}`,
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

  const { readme, exists } = await getCachedFolderPage(folderPath);
  if (!exists) {
    return <MissingPage />;
  }

  const allPosts = await getCachedPosts();
  const originalPath = originalFolderPath(allPosts, folderPath);
  const folderNames = originalPath.split("/");
  const folderPosts = postsInFolder(allPosts, folderPath).map(toArchivePost);
  const subfolders = listSubfolders(allPosts, folderPath);
  const topic = topicOfFirstScreen(pathSegments);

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

  return (
    <>
      <BreadcrumbJsonLd items={breadcrumbJsonLdItems} />
      <PostArchive
        // 다른 폴더로 옮기면 찾던 낱말을 주소에서 다시 읽는다.
        key={folderPath}
        heading={
          <ListHeading
            title={topic?.name ?? folderNames[folderNames.length - 1]}
            description={topic?.description ?? `글 ${folderPosts.length}편`}
            parents={topic ? undefined : <FolderParents pathSegments={folderNames} />}
          />
        }
        posts={folderPosts}
        topics={listTopics(allPosts)}
        total={allPosts.length}
        current={topicKeyOf(folderPath)}
        currentType={topic ? "page" : "true"}
        intro={
          <>
            {subfolders.length > 0 && <SubfolderNav folders={subfolders} />}
            {readme && (
              <section aria-label="소개 글" className="mb-14 max-w-[720px]">
                <MarkdownRenderer
                  content={stripLeadingH1(parseFrontMatter(readme).content)}
                  // 소개 글의 상대 링크가 원래 표기의 글 주소를 가리키게 한다.
                  basePath={`${originalPath}/README`}
                  glossaryTerms={glossaryTerms}
                />
              </section>
            )}
          </>
        }
      />
    </>
  );
}
