import { isDeepStrictEqual } from "node:util";
import { PostRepository } from "@/infra/db/repositories/PostRepository";
import { extractDescription, extractTitle, parseFrontMatter } from "@/lib/markdown";
import type { FrontMatter } from "@/lib/markdown";
import { resolveThumbnailUrl, rewriteImagePaths } from "@/infra/github/image-rewrite";
import type { ChangedFile } from "@/infra/github/api";
import logger from "@/lib/logger";
import { isKnownCategoryKey } from "@/lib/category-meta";
import { shouldSyncFile } from "@/infra/github/file-filter";

const log = logger.child({ module: "PostSyncService" });

type GithubApi = {
  getRepositoryFolderPaths: (
    commitSha: string,
  ) => Promise<ReadonlySet<string> | null>;
  getDirectoryContents: (path?: string) => Promise<
    Array<{ name: string; path: string; sha: string; type: string }>
  >;
  getFileContent: (
    path: string,
  ) => Promise<{ content: string; sha: string } | null>;
  getFileCommitDates: (
    path: string,
  ) => Promise<{ createdAt: Date; updatedAt: Date } | null>;
};

type PostRepo = Pick<
  PostRepository,
  | "create"
  | "deactive"
  | "deactivateByIds"
  | "getAllForSync"
  | "getAllWithContent"
  | "getSyncState"
  | "update"
>;

export type SyncedPageChange = {
  path: string;
  operation: "upsert" | "delete";
};

export type PostSyncOptions = {
  /** 글을 추가, 수정, 비활성화한 직후 부른다. 같은 내용을 다시 저장하면 부르지 않는다. 뒤 단계가 실패해도 호출한 쪽이 변경을 알 수 있다. */
  onPostsChanged?: () => void;
};

export type PostSyncResult = {
  added: number;
  updated: number;
  deleted: number;
  changedPosts: SyncedPageChange[];
  titles: { total: number; updated: number; skipped: number };
  descriptions: { total: number; updated: number; skipped: number };
};

type DerivedFieldRefreshResult = {
  total: number;
  titles: { updated: number; skipped: number };
  descriptions: { updated: number; skipped: number };
};

type PostSource = {
  fileData: { content: string; sha: string };
  commitDates: { createdAt: Date; updatedAt: Date } | null;
};

type UpsertResult = {
  outcome: "added" | "updated" | "skipped";
  /** 기존 행을 갱신했을 때만 있다. */
  postId?: number;
};

type MarkdownFile = {
  path: string;
  sha: string;
};

export function parsePath(filePath: string) {
  const pathParts = filePath.split("/");
  const category = pathParts[0] || "uncategorized";
  const foldersList = pathParts.slice(1, -1);
  const subcategory = foldersList.length > 0 ? foldersList[0] : undefined;
  const title = pathParts[pathParts.length - 1]
    .replace(/\.(md|mdx)$/, "")
    .replace(/_/g, " ");
  return { category, foldersList, subcategory, title };
}

export function normalizeTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const cleaned = raw
    .filter((t): t is string => typeof t === "string")
    .map((t) => t.trim().toLowerCase())
    .filter((t) => t.length > 0);
  return Array.from(new Set(cleaned));
}

export function mergeCategories(pathCategory: string, fmCategories?: string[]): string[] {
  const all = [pathCategory, ...(fmCategories ?? [])]
    .map((c) => c.trim())
    .filter((c) => c.length > 0);
  return Array.from(new Set(all));
}

export function warnUnknownFrontMatterCategories(
  path: string,
  pathCategory: string,
  fmCategories: string[] | undefined,
  repositoryFolderPaths: ReadonlySet<string> | null,
): void {
  if (repositoryFolderPaths == null) return;

  const unknownCategories = (fmCategories ?? [])
    .map((category) => category.trim())
    .filter((category) => category.length > 0)
    .filter((category) => category !== pathCategory)
    .filter((category) => !repositoryFolderPaths.has(category))
    .filter((category) => !isKnownCategoryKey(category));

  const uniqueUnknownCategories = Array.from(new Set(unknownCategories));

  if (uniqueUnknownCategories.length === 0) return;

  log.warn(
    { path, categories: uniqueUnknownCategories },
    "frontmatter categories 에 알려지지 않은 category key 포함",
  );
}

export function resolveFrontMatterMeta(
  frontMatter: FrontMatter,
  path: string,
): {
  tags: string[];
  series: string | null;
  seriesOrder: number | null;
} {
  const tags = normalizeTags(frontMatter.tags);
  const rawSeries =
    typeof frontMatter.series === "string" ? frontMatter.series.trim() : "";
  const rawOrder = frontMatter.seriesOrder;

  let series: string | null = null;
  let seriesOrder: number | null = null;

  if (rawSeries) {
    const parsedOrder =
      typeof rawOrder === "number"
        ? rawOrder
        : typeof rawOrder === "string" && rawOrder.trim() !== ""
          ? Number(rawOrder)
          : NaN;

    if (Number.isFinite(parsedOrder) && parsedOrder >= 0) {
      series = rawSeries;
      seriesOrder = Math.trunc(parsedOrder);
    } else {
      log.warn(
        { path, series: rawSeries, rawOrder },
        "frontmatter 'series' 있으나 'seriesOrder' 누락/유효하지 않음 — series 메타 무시",
      );
    }
  }

  return { tags, series, seriesOrder };
}

/**
 * 두 원문에서 frontmatter 의 `description` 과 `index` 말고 달라진 것이 없는지 본다. 내용이 같아도 true 다.
 * 파서가 frontmatter 뒤의 빈 줄을 버리므로, frontmatter 가 없는 원문도 앞머리의 빈 줄을 빼고 비교한다.
 */
function isSameExceptSearchFields(before: string, after: string): boolean {
  const [previous, next] = [before, after].map((markdown) => {
    const { frontMatter, content } = parseFrontMatter(markdown);
    return {
      frontMatter: { ...frontMatter, description: undefined, index: undefined },
      body: content.replace(/^\s*\n/, ""),
    };
  });
  return isDeepStrictEqual(previous, next);
}

export class PostSyncService {
  constructor(
    private postRepo: PostRepo,
    private githubApi: GithubApi,
    private options: PostSyncOptions = {},
  ) {}

  async syncAll(headSha: string): Promise<PostSyncResult> {
    let added = 0;
    let updated = 0;

    const repositoryFolderPaths =
      await this.githubApi.getRepositoryFolderPaths(headSha);
    const githubFiles = await this.collectMarkdownFiles();
    log.info(
      { count: githubFiles.length },
      `GitHub에서 마크다운 파일 ${githubFiles.length}개 발견`,
    );

    const existingPosts = await this.postRepo.getAllForSync();
    const existingPathMap = new Map(existingPosts.map((post) => [post.path, post]));
    const processedPaths = new Set<string>();
    // DB 는 경로의 대소문자를 구분하지 않아, 대소문자만 바뀐 파일은 옛 경로의 행을 갱신한다.
    // 그 행은 옛 경로로 조회돼 있어 id 로 기억해야 아래에서 비활성화하지 않는다.
    const updatedPostIds = new Set<number>();
    const changedPosts: SyncedPageChange[] = [];

    for (const file of githubFiles) {
      processedPaths.add(file.path);
      const existing = existingPathMap.get(file.path);
      if (existing?.isActive && existing.sha === file.sha) continue;

      const { outcome, postId } = await this.upsert(
        file.path,
        await this.fetchSource(file.path),
        repositoryFolderPaths,
      );
      if (postId !== undefined) updatedPostIds.add(postId);
      if (outcome === "added") added++;
      if (outcome === "updated") updated++;
      if (outcome !== "skipped") {
        changedPosts.push({ path: file.path, operation: "upsert" });
        log.info(
          { path: file.path, result: outcome },
          `${outcome}: ${file.path}`,
        );
      }
    }

    const postsToDeactivate = existingPosts.filter(
      (post) =>
        post.isActive &&
        !processedPaths.has(post.path) &&
        !updatedPostIds.has(post.id),
    );
    const deleted = await this.postRepo.deactivateByIds(
      postsToDeactivate.map((post) => post.id),
    );
    if (deleted > 0) {
      this.options.onPostsChanged?.();
      changedPosts.push(
        ...postsToDeactivate.map((post) => ({
          path: post.path,
          operation: "delete" as const,
        })),
      );
      log.info({ deleted }, `비활성화 완료: ${deleted}개`);
    }

    const derivedFields = await this.refreshDerivedFields();

    return {
      added,
      updated,
      deleted,
      changedPosts,
      titles: { total: derivedFields.total, ...derivedFields.titles },
      descriptions: {
        total: derivedFields.total,
        ...derivedFields.descriptions,
      },
    };
  }

  async syncChanged(
    changedFiles: ChangedFile[],
    headSha: string,
  ): Promise<PostSyncResult> {
    let added = 0;
    let updated = 0;
    let deleted = 0;
    const changedPosts: SyncedPageChange[] = [];
    const needsFolderPaths = changedFiles.some(
      (file) => file.status !== "removed",
    );
    const repositoryFolderPaths = needsFolderPaths
      ? await this.githubApi.getRepositoryFolderPaths(headSha)
      : null;

    // 조회를 모두 마친 뒤 DB 를 바꾼다. 중간에 조회가 실패하면 이름을 바꾼 글이
    // 옛 경로만 비활성화된 채 다음 동기화까지 사라진다.
    const sources = new Map<string, PostSource | null>();
    for (const file of changedFiles) {
      if (file.status === "removed" || !shouldSyncFile(file.filename)) continue;
      sources.set(file.filename, await this.fetchSource(file.filename));
    }

    // 비활성화를 모두 끝낸 뒤 저장한다. 대소문자만 다른 두 경로는 DB 에서 같은 행이라,
    // 저장한 뒤에 옛 경로를 비활성화하면 방금 저장한 글이 사라진다.
    for (const file of changedFiles) {
      if (file.status === "removed") {
        if (await this.postRepo.deactive(file.filename)) {
          deleted++;
          this.options.onPostsChanged?.();
        }
        // 앞 동기화가 글만 내리고 실패했을 수 있어, 이미 내려간 글도 역참조 정리 대상에 넣는다.
        changedPosts.push({ path: file.filename, operation: "delete" });
        log.info({ filename: file.filename }, `삭제: ${file.filename}`);
        continue;
      }

      if (file.status === "renamed" && file.previous_filename) {
        if (await this.postRepo.deactive(file.previous_filename)) {
          deleted++;
          this.options.onPostsChanged?.();
        }
        changedPosts.push({
          path: file.previous_filename,
          operation: "delete",
        });
        log.info(
          { filename: file.previous_filename },
          `이름 변경(삭제): ${file.previous_filename}`,
        );
      }
    }

    for (const file of changedFiles) {
      const source = sources.get(file.filename);
      if (source === undefined) continue;

      const { outcome } = await this.upsert(
        file.filename,
        source,
        repositoryFolderPaths,
      );
      if (outcome === "added") added++;
      if (outcome === "updated") updated++;
      if (outcome !== "skipped") {
        changedPosts.push({ path: file.filename, operation: "upsert" });
      }
      log.info(
        { status: file.status, filename: file.filename, result: outcome },
        `${file.status}: ${file.filename} → ${outcome}`,
      );
    }

    const derivedFields = await this.refreshDerivedFields();

    return {
      added,
      updated,
      deleted,
      changedPosts,
      titles: { total: derivedFields.total, ...derivedFields.titles },
      descriptions: {
        total: derivedFields.total,
        ...derivedFields.descriptions,
      },
    };
  }

  async refreshDerivedFields(): Promise<DerivedFieldRefreshResult> {
    const allPosts = await this.postRepo.getAllWithContent();
    const titles = { updated: 0, skipped: 0 };
    const descriptions = { updated: 0, skipped: 0 };

    for (const post of allPosts) {
      if (!post.content) {
        titles.skipped++;
        descriptions.skipped++;
        continue;
      }

      const updates: { title?: string; description?: string } = {};
      const parsed = parseFrontMatter(post.content);
      const extractedTitle = extractTitle(post.content, parsed.frontMatter);
      if (extractedTitle && extractedTitle !== post.title) {
        updates.title = extractedTitle;
        titles.updated++;
      } else {
        titles.skipped++;
      }

      const extractedDescription = extractDescription(post.content, 200, parsed);
      if (extractedDescription !== post.description) {
        updates.description = extractedDescription;
        descriptions.updated++;
      } else {
        descriptions.skipped++;
      }

      if (Object.keys(updates).length > 0) {
        // 글을 고친 것이 아니므로 수정일을 지킨다. 넘기지 않으면 지금 시각이 되어 최신 글 맨 위로 올라온다.
        await this.postRepo.update(post.id, {
          ...updates,
          updatedAt: post.updatedAt,
        });
      }
    }

    return { total: allPosts.length, titles, descriptions };
  }

  /** 파일이 없으면 null 이다. */
  private async fetchSource(filePath: string): Promise<PostSource | null> {
    const [fileData, commitDates] = await Promise.all([
      this.githubApi.getFileContent(filePath),
      this.githubApi.getFileCommitDates(filePath),
    ]);
    return fileData && { fileData, commitDates };
  }

  private async upsert(
    filePath: string,
    source: PostSource | null,
    repositoryFolderPaths: ReadonlySet<string> | null,
  ): Promise<UpsertResult> {
    if (!source) return { outcome: "skipped" };
    const { fileData, commitDates } = source;

    const {
      category,
      foldersList,
      subcategory,
      title: filenameTitle,
    } = parsePath(filePath);
    const { frontMatter } = parseFrontMatter(fileData.content);
    const thumbnailUrl = resolveThumbnailUrl(frontMatter.thumbnail, filePath);
    const content = rewriteImagePaths(fileData.content, filePath);
    const title = extractTitle(content) || filenameTitle;
    const description = extractDescription(content, 200);
    const { tags, series, seriesOrder } = resolveFrontMatterMeta(frontMatter, filePath);
    warnUnknownFrontMatterCategories(
      filePath,
      category,
      frontMatter.categories,
      repositoryFolderPaths,
    );
    const categories = mergeCategories(category, frontMatter.categories);

    const existing = await this.postRepo.getSyncState(filePath);

    if (existing) {
      // 요약이나 색인 여부만 고친 글이 최신 글 맨 위로 올라오지 않게 한다. 내용이 같을 때도 지켜야 실패한 동기화를 다시 돌려도 날짜가 남는다.
      // 저장된 이미지 주소에는 저장할 때의 경로가 들어 있어, 새 원문도 그 경로로 바꿔 비교한다.
      const keepsUpdatedAt =
        existing.content !== null &&
        isSameExceptSearchFields(
          existing.content,
          rewriteImagePaths(fileData.content, existing.path),
        );
      await this.postRepo.update(existing.id, {
        title,
        path: filePath,
        slug: filePath,
        content,
        description,
        thumbnailUrl,
        sha: fileData.sha,
        category,
        subcategory,
        folders: foldersList,
        tags,
        series,
        seriesOrder,
        categories,
        isActive: true,
        updatedAt: keepsUpdatedAt
          ? existing.updatedAt
          : (commitDates?.updatedAt ?? new Date()),
      });
      // 앞 동기화가 뒤 단계에서 실패하면 이미 저장한 글을 다시 저장한다.
      // 대소문자만 바뀐 글은 sha 가 같아도 경로가 다르다.
      if (
        !existing.isActive ||
        existing.sha !== fileData.sha ||
        existing.path !== filePath
      ) {
        this.options.onPostsChanged?.();
      }
      return { outcome: "updated", postId: existing.id };
    } else {
      await this.postRepo.create({
        title,
        path: filePath,
        slug: filePath,
        category,
        subcategory,
        folders: foldersList,
        tags,
        series,
        seriesOrder,
        categories,
        content,
        description,
        thumbnailUrl,
        sha: fileData.sha,
        ...(commitDates && {
          createdAt: commitDates.createdAt,
          updatedAt: commitDates.updatedAt,
        }),
      });
      this.options.onPostsChanged?.();
      return { outcome: "added" };
    }
  }

  private async collectMarkdownFiles(
    path: string = "",
    files: MarkdownFile[] = [],
  ): Promise<MarkdownFile[]> {
    const contents = await this.githubApi.getDirectoryContents(path);
    for (const item of contents) {
      if (item.name.startsWith(".")) continue;
      if (item.type === "dir") {
        await this.collectMarkdownFiles(item.path, files);
      } else if (item.type === "file" && shouldSyncFile(item.name)) {
        files.push({ path: item.path, sha: item.sha });
      }
    }
    return files;
  }
}
