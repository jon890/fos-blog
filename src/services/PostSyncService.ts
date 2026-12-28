import { isDeepStrictEqual } from "node:util";
import { PostRepository } from "@/infra/db/repositories/PostRepository";
import { extractDescription, extractTitle, parseFrontMatter } from "@/lib/markdown";
import type { FrontMatter } from "@/lib/markdown";
import { resolveThumbnailUrl, rewriteImagePaths } from "@/infra/github/image-rewrite";
import type { ChangedFile } from "@/infra/github/api";
import logger from "@/lib/logger";
import { topicKeyOf } from "@/lib/category-meta";
import { normalizeTag } from "@/lib/path-utils";
import { shouldSyncFile } from "@/infra/github/file-filter";

const log = logger.child({ module: "PostSyncService" });

// posts 스키마의 컬럼이 담는 한도. 넘는 값은 DB 가 오류로 거절해 동기화 전체를 멈춘다.
const TITLE_MAX_LENGTH = 500;
const SERIES_MAX_LENGTH = 255;
const SERIES_ORDER_MAX = 2_147_483_647;

/** MySQL 이 세는 글자 수. 이모지도 한 글자다. */
function countCharacters(value: string): number {
  return Array.from(value).length;
}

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
  | "getPostId"
  | "getSyncState"
  | "movePost"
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
  title: string;
  fileData: { content: string; sha: string };
  commitDates: { createdAt: Date; updatedAt: Date } | null;
};

type SaveResult = Pick<PostSyncResult, "added" | "updated" | "deleted" | "changedPosts">;

type MarkdownFile = {
  path: string;
  sha: string;
};

type StoredFile = Awaited<ReturnType<PostRepo["getAllForSync"]>>[number];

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
    .map(normalizeTag)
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
    .filter((category) => topicKeyOf(category) === "etc");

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

    const order = Math.trunc(parsedOrder);
    if (!(parsedOrder >= 0 && order <= SERIES_ORDER_MAX)) {
      log.warn(
        { path, series: rawSeries, rawOrder },
        "frontmatter 'series' 있으나 'seriesOrder' 누락/유효하지 않음 — series 메타 무시",
      );
    } else if (countCharacters(rawSeries) > SERIES_MAX_LENGTH) {
      log.warn(
        { path, series: rawSeries, maxLength: SERIES_MAX_LENGTH },
        "frontmatter 'series' 가 너무 긺 — series 메타 무시",
      );
    } else {
      series = rawSeries;
      seriesOrder = order;
    }
  }

  return { tags, series, seriesOrder };
}

/**
 * 두 원문에서 frontmatter 의 `description`, `index`, `thumbnail` 말고 달라진 것이 없는지 본다. 내용이 같아도 true 다.
 * 파서가 frontmatter 뒤의 빈 줄을 버리므로, frontmatter 가 없는 원문도 앞머리의 빈 줄을 빼고 비교한다.
 */
function isSameArticle(before: string, after: string): boolean {
  const [previous, next] = [before, after].map((markdown) => {
    const { frontMatter, content } = parseFrontMatter(markdown);
    return {
      frontMatter: { ...frontMatter, description: undefined, index: undefined, thumbnail: undefined },
      body: content.replace(/^\s*\n/, ""),
    };
  });
  return isDeepStrictEqual(previous, next);
}

/**
 * 전체 동기화에서 옮긴 글을 찾아 새 경로마다 옛 경로를 돌려준다. 변경 목록이 없어 파일 해시로 견준다.
 * 같은 해시의 파일이나 사라진 글이 여럿이면 어느 글을 옮겼는지 알 수 없으므로 새 글로 둔다.
 */
function findMovedPaths(
  files: MarkdownFile[],
  storedPosts: StoredFile[],
  gonePosts: StoredFile[],
): Map<string, string> {
  // DB 처럼 경로의 대소문자를 구분하지 않는다. 대소문자만 바뀐 글은 같은 행이라 옮긴 글이 아니다.
  const activePaths = new Set(
    storedPosts.filter(({ isActive }) => isActive).map(({ path }) => path.toLowerCase()),
  );
  const movedPaths = new Map<string, string>();
  for (const { path, sha } of files) {
    if (activePaths.has(path.toLowerCase())) continue;
    if (files.filter((file) => file.sha === sha).length > 1) continue;
    const candidates = gonePosts.filter((post) => post.sha === sha);
    if (candidates.length === 1) movedPaths.set(path, candidates[0].path);
  }
  return movedPaths;
}

export class PostSyncService {
  constructor(
    private postRepo: PostRepo,
    private githubApi: GithubApi,
    private options: PostSyncOptions = {},
  ) {}

  async syncAll(headSha: string): Promise<PostSyncResult> {
    const repositoryFolderPaths =
      await this.githubApi.getRepositoryFolderPaths(headSha);
    const githubFiles = await this.collectMarkdownFiles();
    log.info(
      { count: githubFiles.length },
      `GitHub에서 마크다운 파일 ${githubFiles.length}개 발견`,
    );

    const existingPosts = await this.postRepo.getAllForSync();
    const existingPathMap = new Map(existingPosts.map((post) => [post.path, post]));
    const changedPosts: SyncedPageChange[] = [];

    // 조회를 모두 마친 뒤 DB 를 바꾼다. 글마다 조회하고 바로 저장하면, 중간에 조회가 실패했을 때
    // 옮긴 글이 새 경로와 아직 내리지 않은 옛 경로에 함께 보인다.
    const sources = new Map<string, PostSource | null>();
    for (const file of githubFiles) {
      const existing = existingPathMap.get(file.path);
      if (existing?.isActive && existing.sha === file.sha) continue;
      sources.set(file.path, await this.fetchSource(file.path));
    }

    const githubPaths = new Set(githubFiles.map((file) => file.path));
    const missingPosts = existingPosts.filter(
      (post) => post.isActive && !githubPaths.has(post.path),
    );
    // DB 는 경로의 대소문자를 구분하지 않아, 대소문자만 바뀐 파일은 옛 경로의 행을 갱신한다.
    // 그 행은 사라진 글이 아니므로 비활성화하지 않는다.
    const renamedPostIds =
      missingPosts.length > 0
        ? await this.findPostIds(
            [...sources.keys()].filter((path) => !existingPathMap.has(path)),
          )
        : new Set<number>();
    const gonePosts = missingPosts.filter((post) => !renamedPostIds.has(post.id));
    const movedPaths = findMovedPaths(githubFiles, existingPosts, gonePosts);
    // 저장하지 않을 글은 옮기지 않으므로 여기서 내린다.
    for (const [path, source] of sources) if (!source) movedPaths.delete(path);
    const movedFrom = new Set(movedPaths.values());
    const postsToDeactivate = gonePosts.filter((post) => !movedFrom.has(post.path));

    // 비활성화를 끝낸 뒤 저장한다. 저장하다 실패해도 같은 글이 두 경로에 보이지 않는다.
    // 옮긴 글은 저장할 때 옛 경로를 함께 내린다.
    const deactivated = await this.postRepo.deactivateByIds(
      postsToDeactivate.map((post) => post.id),
    );
    if (deactivated > 0) {
      this.options.onPostsChanged?.();
      changedPosts.push(
        ...postsToDeactivate.map((post) => ({
          path: post.path,
          operation: "delete" as const,
        })),
      );
      log.info({ deleted: deactivated }, `비활성화 완료: ${deactivated}개`);
    }

    const saved = await this.saveAll(sources, movedPaths, repositoryFolderPaths);
    const derivedFields = await this.refreshDerivedFields();

    return {
      ...saved,
      deleted: deactivated + saved.deleted,
      changedPosts: [...changedPosts, ...saved.changedPosts],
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

    // 저장하지 않을 글은 앞에 저장한 내용을 그대로 보인다. 경로의 대소문자만 바뀐 글은
    // 옛 경로가 같은 행이라, 내리면 다시 켤 저장이 없어 사라진다.
    const keptPostIds = await this.findPostIds(
      [...sources].flatMap(([path, source]) => (source ? [] : [path])),
    );
    const isKept = async (path: string) => {
      if (keptPostIds.size === 0) return false;
      const postId = await this.postRepo.getPostId(path);
      return postId !== null && keptPostIds.has(postId);
    };

    const movedPaths = await this.findRenamedPaths(changedFiles, sources);

    // 옮긴 글만 저장할 때 옛 경로를 함께 내리고, 나머지는
    // 비활성화를 모두 끝낸 뒤 저장한다. 대소문자만 다른 두 경로는 DB 에서 같은 행이라,
    // 저장한 뒤에 옛 경로를 비활성화하면 방금 저장한 글이 사라진다.
    for (const file of changedFiles) {
      if (file.status === "removed") {
        if (await isKept(file.filename)) continue;
        if (await this.postRepo.deactive(file.filename)) {
          deleted++;
          this.options.onPostsChanged?.();
        }
        // 앞 동기화가 글만 내리고 실패했을 수 있어, 이미 내려간 글도 역참조 정리 대상에 넣는다.
        changedPosts.push({ path: file.filename, operation: "delete" });
        log.info({ filename: file.filename }, `삭제: ${file.filename}`);
        continue;
      }

      if (
        file.status === "renamed" &&
        file.previous_filename &&
        !movedPaths.has(file.filename) &&
        !(await isKept(file.previous_filename))
      ) {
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

    const saved = await this.saveAll(sources, movedPaths, repositoryFolderPaths);
    const derivedFields = await this.refreshDerivedFields();

    return {
      ...saved,
      deleted: deleted + saved.deleted,
      changedPosts: [...changedPosts, ...saved.changedPosts],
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

  /** 경로에 해당하는 글의 id. DB 처럼 경로의 대소문자를 구분하지 않고, 비활성 글도 찾는다. */
  private async findPostIds(paths: string[]): Promise<Set<number>> {
    const ids = new Set<number>();
    for (const path of paths) {
      const id = await this.postRepo.getPostId(path);
      if (id !== null) ids.add(id);
    }
    return ids;
  }

  /**
   * 증분 동기화에서 옮긴 글을 찾아 새 경로마다 옛 경로를 돌려준다.
   * 옛 경로의 행이 이번에 다시 쓰거나 남길 행이면(대소문자만 바뀐 이름, 두 글의 이름 맞바꾸기) 옮긴 글로 보지 않는다.
   * 저장하면서 그 행을 내리면 앞에서 저장한 글이 사라진다.
   */
  private async findRenamedPaths(
    changedFiles: ChangedFile[],
    sources: Map<string, PostSource | null>,
  ): Promise<Map<string, string>> {
    const movedPaths = new Map<string, string>();
    const renamedFiles = changedFiles.filter(
      (file) => file.status === "renamed" && sources.get(file.filename),
    );
    if (renamedFiles.length === 0) return movedPaths;

    const sourcePostIds = await this.findPostIds([...sources.keys()]);
    for (const { filename, previous_filename: previousPath } of renamedFiles) {
      if (!previousPath) continue;
      const previousId = await this.postRepo.getPostId(previousPath);
      if (previousId !== null && !sourcePostIds.has(previousId)) {
        movedPaths.set(filename, previousPath);
      }
    }
    return movedPaths;
  }

  /** 조회한 글을 모두 저장한다. movedPaths 는 옮긴 글의 새 경로와 옛 경로다. */
  private async saveAll(
    sources: Map<string, PostSource | null>,
    movedPaths: Map<string, string>,
    repositoryFolderPaths: ReadonlySet<string> | null,
  ): Promise<SaveResult> {
    const result: SaveResult = { added: 0, updated: 0, deleted: 0, changedPosts: [] };
    for (const [path, source] of sources) {
      if (!source) {
        log.info({ path }, `skipped: ${path}`);
        continue;
      }
      const previousPath = movedPaths.get(path);
      const { outcome, deactivated } = await this.upsert(
        path,
        source,
        repositoryFolderPaths,
        previousPath,
      );
      result[outcome]++;
      if (previousPath !== undefined) {
        if (deactivated) result.deleted++;
        result.changedPosts.push({ path: previousPath, operation: "delete" });
      }
      result.changedPosts.push({ path, operation: "upsert" });
      log.info({ path, previousPath, result: outcome }, `${outcome}: ${path}`);
    }
    return result;
  }

  /** 저장할 수 없으면 null 이다. 파일이 없거나 제목이 너무 길 때다. */
  private async fetchSource(filePath: string): Promise<PostSource | null> {
    const [fileData, commitDates] = await Promise.all([
      this.githubApi.getFileContent(filePath),
      this.githubApi.getFileCommitDates(filePath),
    ]);
    if (!fileData) return null;

    const title =
      extractTitle(rewriteImagePaths(fileData.content, filePath)) ||
      parsePath(filePath).title;
    const titleLength = countCharacters(title);
    if (titleLength > TITLE_MAX_LENGTH) {
      log.warn(
        { path: filePath, titleLength, maxLength: TITLE_MAX_LENGTH },
        "제목이 너무 길어 글을 저장하지 않음 — 이미 저장된 글은 앞의 내용을 유지",
      );
      return null;
    }
    return { title, fileData, commitDates };
  }

  /** previousPath 는 옮긴 글의 옛 경로다. 그 글의 날짜, 조회수, 댓글을 이어받는다. */
  private async upsert(
    filePath: string,
    source: PostSource,
    repositoryFolderPaths: ReadonlySet<string> | null,
    previousPath?: string,
  ): Promise<{ outcome: "added" | "updated"; deactivated: boolean }> {
    const { title, fileData, commitDates } = source;

    const { category, foldersList, subcategory } = parsePath(filePath);
    const { frontMatter } = parseFrontMatter(fileData.content);
    const thumbnailUrl = resolveThumbnailUrl(frontMatter.thumbnail, filePath);
    const content = rewriteImagePaths(fileData.content, filePath);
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
    const previous = previousPath
      ? await this.postRepo.getSyncState(previousPath)
      : null;
    // 새 경로만 활성이면 앞 동기화가 이미 옮긴 글이다. 뒤 단계에서 실패해 같은 변경을 다시 처리하는 것이라 이어받을 것이 없다.
    const moved =
      previous && (previous.isActive || !existing?.isActive) ? previous : null;

    // 요약, 색인 여부, 대표 이미지만 고친 글과 그대로 옮긴 글이 방금 고친 글로 보이지 않게 한다. 내용이 같을 때도 지켜야 실패한 동기화를 다시 돌려도 날짜가 남는다.
    // 새 경로의 글이 활성이면 앞 동기화가 이미 옮긴 것이라 그 글과, 아니면 옛 경로의 글과 비교한다.
    // 저장된 이미지 주소에는 저장할 때의 경로가 들어 있어, 새 원문도 그 경로로 바꿔 비교한다.
    const stored = existing?.isActive ? existing : (moved ?? existing);
    const keptUpdatedAt =
      stored &&
      stored.content !== null &&
      isSameArticle(
        stored.content,
        rewriteImagePaths(fileData.content, stored.path),
      )
        ? stored.updatedAt
        : null;

    const now = new Date();
    const post = {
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
      updatedAt: keptUpdatedAt ?? commitDates?.updatedAt ?? now,
    };

    if (moved) {
      // GitHub 의 커밋 이력은 이름 변경을 따라가지 않아, 옮긴 글의 첫 커밋은 옮긴 날이다. 옛 글의 작성일을 쓴다.
      // 옮겼다가 되돌린 글은 두 경로에 행이 있다. 먼저 쓴 날짜를 지킨다.
      const createdAt =
        existing && existing.createdAt < moved.createdAt
          ? existing.createdAt
          : moved.createdAt;
      const deactivated = await this.postRepo.movePost(
        moved.path,
        { ...post, createdAt },
        existing?.id,
      );
      this.options.onPostsChanged?.();
      return { outcome: existing ? "updated" : "added", deactivated };
    }

    if (existing) {
      await this.postRepo.update(existing.id, post);
      // 앞 동기화가 뒤 단계에서 실패하면 이미 저장한 글을 다시 저장한다.
      // 대소문자만 바뀐 글은 sha 가 같아도 경로가 다르다.
      if (
        !existing.isActive ||
        existing.sha !== fileData.sha ||
        existing.path !== filePath
      ) {
        this.options.onPostsChanged?.();
      }
      return { outcome: "updated", deactivated: false };
    }

    await this.postRepo.create({ ...post, createdAt: commitDates?.createdAt ?? now });
    this.options.onPostsChanged?.();
    return { outcome: "added", deactivated: false };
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
