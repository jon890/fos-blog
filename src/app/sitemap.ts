import type { MetadataRoute } from "next";
import { unstable_cache } from "next/cache";
import { getRepositories } from "@/infra/db/repositories";
import { isUnlistedPath } from "@/infra/db/unlisted-posts";
import { env } from "@/env";
import { isCategoryIndexable } from "@/lib/category-index-policy";
import { parseDate } from "@/lib/date-utils";
import { isContentIndexable } from "@/lib/markdown";
import { computeFolderPaths, normalizeCategoryPathSegments } from "@/lib/path-utils";

// 이미지는 DB 없이 빌드한다. 빌드 때 만들어 두면 글이 빠진 sitemap 이 배포 직후에 나가므로 요청 때 만든다.
export const dynamic = "force-dynamic";

function normalizedCategoryPath(pathSegments: string[]): string {
  return normalizeCategoryPathSegments(pathSegments).join("/");
}

function countDirectPostsByFolder(postPaths: string[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const postPath of postPaths) {
    const pathSegments = postPath.split("/");
    const folderPath = normalizedCategoryPath(pathSegments.slice(0, -1));
    counts.set(folderPath, (counts.get(folderPath) ?? 0) + 1);
  }

  return counts;
}

type SitemapPost = Awaited<ReturnType<ReturnType<typeof getRepositories>["post"]["getAllPostsForSitemap"]>>[number];

/** 날짜를 알 수 없으면 지금 시각으로 채우지 않고 뺀다. 검색엔진은 날짜가 실제와 다르면 사이트 전체의 날짜를 믿지 않는다. */
function lastModifiedOf(date: Date | null | undefined): { lastModified?: Date } {
  return date ? { lastModified: date } : {};
}

function latestDate(posts: SitemapPost[]): Date | null {
  return posts.reduce<Date | null>((latest, { updatedAt }) => {
    const date = parseDate(updatedAt);
    return date && (!latest || date > latest) ? date : latest;
  }, null);
}

/**
 * 카테고리 화면이 보여 주는 글을 폴더별로 모은다.
 * 화면은 하위 폴더까지의 글과, 다른 폴더에 있지만 `categories` 에 그 폴더를 적은 글을 보여 준다.
 */
function groupPostsByCategoryPage(posts: SitemapPost[]): Map<string, SitemapPost[]> {
  const groups = new Map<string, SitemapPost[]>();

  for (const post of posts) {
    const folderPaths = new Set([
      ...computeFolderPaths([post.path]).map(normalizedCategoryPath),
      ...post.categories.map((category) => normalizedCategoryPath(category.split("/"))),
    ]);
    for (const folderPath of folderPaths) {
      const group = groups.get(folderPath);
      if (group) group.push(post);
      else groups.set(folderPath, [post]);
    }
  }

  return groups;
}

async function buildSitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = env.NEXT_PUBLIC_SITE_URL;

  const { category, folder, glossary, post } = getRepositories();

  const [categories, readmeLengths, postsData, glossaryTermCount] = await Promise.all([
    category.getCategories(),
    folder.getReadmeLengths(),
    post.getAllPostsForSitemap(),
    glossary.countTerms(),
  ]);

  const latestPostDate = lastModifiedOf(latestDate(postsData));
  // 카테고리 화면은 목록에서 뺀 글을 세지 않는다. 함께 세면 404 나 noindex 인 주소가 사이트맵에 들어간다.
  const listedPosts = postsData.filter(({ path }) => !isUnlistedPath(path));
  const postsByCategoryPage = groupPostsByCategoryPage(listedPosts);

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      ...latestPostDate,
      changeFrequency: "daily",
      priority: 1,
    },
    {
      url: `${baseUrl}/categories`,
      ...latestPostDate,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    // 용어가 없는 화면은 noindex 다.
    ...(glossaryTermCount > 0
      ? [{ url: `${baseUrl}/glossary`, changeFrequency: "weekly" as const, priority: 0.5 }]
      : []),
    {
      url: `${baseUrl}/about`,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/privacy`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${baseUrl}/contact`,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  const folderPaths = computeFolderPaths(listedPosts.map(({ path }) => path));
  const directPostCounts = countDirectPostsByFolder(listedPosts.map(({ path }) => path));
  const shouldIncludeCategory = (pathSegments: string[]) => {
    const folderPath = normalizedCategoryPath(pathSegments);
    return isCategoryIndexable({
      readmeLength: readmeLengths.get(folderPath) ?? 0,
      directPostCount: directPostCounts.get(folderPath) ?? 0,
      postContents: (postsByCategoryPage.get(folderPath) ?? []).map(({ content }) => content),
    });
  };

  const categoryLastModified = (pathSegments: string[]) =>
    lastModifiedOf(latestDate(postsByCategoryPage.get(normalizedCategoryPath(pathSegments)) ?? []));

  const categoryPages: MetadataRoute.Sitemap = categories
    .filter((cat) => shouldIncludeCategory([cat.slug]))
    .map((cat) => ({
      url: `${baseUrl}/category/${normalizeCategoryPathSegments([cat.slug]).map(encodeURIComponent).join("/")}`,
      ...categoryLastModified([cat.slug]),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }));

  const folderPages: MetadataRoute.Sitemap = folderPaths.filter(shouldIncludeCategory).map((pathSegments) => ({
    url: `${baseUrl}/category/${normalizeCategoryPathSegments(pathSegments).map(encodeURIComponent).join("/")}`,
    ...categoryLastModified(pathSegments),
    changeFrequency: "weekly" as const,
    priority: 0.6,
  }));

  const postPages: MetadataRoute.Sitemap = postsData
    .filter(({ content }) => isContentIndexable(content))
    .map(({ path, updatedAt }) => ({
      url: `${baseUrl}/posts/${path.split("/").map(encodeURIComponent).join("/")}`,
      ...lastModifiedOf(parseDate(updatedAt)),
      changeFrequency: "monthly" as const,
      priority: 0.8,
    }));

  const pages = [...staticPages, ...categoryPages, ...folderPages, ...postPages];
  const pagesByUrl = new Map<string, MetadataRoute.Sitemap[number]>();
  for (const page of pages) {
    if (!pagesByUrl.has(page.url)) {
      pagesByUrl.set(page.url, page);
    }
  }

  return Array.from(pagesByUrl.values());
}

// 60초마다 다시 만든다. 조회 실패는 잡지 않고 던져야 앞서 만든 결과가 계속 나간다.
const getCachedSitemap = unstable_cache(() => buildSitemap(), ["sitemap"], {
  revalidate: 60,
});

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return getCachedSitemap();
}
