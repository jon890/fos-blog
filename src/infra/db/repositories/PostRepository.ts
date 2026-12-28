import { and, asc, desc, eq, inArray, isNotNull, like, ne, or, sql, type SQL } from "drizzle-orm";
import { comments, NewPost, posts, visitLogs, visitStats } from "../schema";
import { UpdatePost } from "../schema/posts";
import type { PostData, SeriesInfo } from "../types";
import { BaseRepository } from "./BaseRepository";
import { env } from "@/env";
import logger from "@/lib/logger";
import { normalizeTag } from "@/lib/path-utils";

const log = logger.child({ module: "infra/db/repositories/PostRepository" });

/** `updated_at` 은 ON UPDATE 컬럼이라 제 값을 다시 넣지 않으면 내린 시각으로 바뀐다. 되살릴 때 이 날짜를 쓴다. */
const DEACTIVATED = { isActive: false, updatedAt: sql`${posts.updatedAt}` };

function escapeLikePattern(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&");
}

/**
 * ngram 인덱스는 두 글자 단위라 한 글자 낱말을 놓치고, BOOLEAN MODE 는 `+` 같은 기호를 연산자나 구분자로 읽는다.
 * 이런 검색어는 오류 없이 빈 결과가 되므로(`N+1`, `I/O`, `락`) 글자와 숫자로 된 두 글자 이상 낱말만 인덱스로 찾는다.
 */
function canUseFulltextSearch(words: string[]): boolean {
  return words.every((word) => /^[\p{L}\p{N}]{2,}$/u.test(word));
}

export function tagIntersectionSize(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const set = new Set(a.map((t) => t.toLowerCase()));
  let count = 0;
  for (const t of b) if (set.has(t.toLowerCase())) count++;
  return count;
}

/** 목록 한 줄과 주제별 글 수에 필요한 값. 목록 화면이 모든 글을 읽으므로 본문과 요약은 담지 않는다. */
export type PostListRow = Pick<PostData, "title" | "path" | "category"> & {
  categories: string[];
  createdAt: Date;
};

export class PostRepository extends BaseRepository {
  async getPostsByCategory(category: string): Promise<PostData[]> {
    const result = await this.db
      .select({
        title: posts.title,
        path: posts.path,
        slug: posts.slug,
        category: posts.category,
        subcategory: posts.subcategory,
        folders: posts.folders,
        description: posts.description,
        thumbnailUrl: posts.thumbnailUrl,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(and(eq(posts.category, category), eq(posts.isActive, true)))
      .orderBy(posts.title);

    return result.map((p) => ({
      ...p,
      folders: p.folders || [],
    }));
  }

  async getRecentPosts(limit: number = 10): Promise<PostData[]> {
    const result = await this.db
      .select({
        title: posts.title,
        path: posts.path,
        slug: posts.slug,
        category: posts.category,
        categories: posts.categories,
        subcategory: posts.subcategory,
        folders: posts.folders,
        description: posts.description,
        thumbnailUrl: posts.thumbnailUrl,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(eq(posts.isActive, true))
      .orderBy(desc(posts.updatedAt))
      .limit(limit);

    return result.map((p) => ({
      ...p,
      folders: p.folders || [],
    }));
  }

  async getRecentActive({ limit = 50 }: { limit?: number } = {}): Promise<
    Array<
      Pick<
        PostData,
        | "title"
        | "path"
        | "slug"
        | "category"
        | "subcategory"
        | "folders"
        | "description"
        | "content"
        | "createdAt"
      >
    >
  > {
    const result = await this.db
      .select({
        title: posts.title,
        path: posts.path,
        slug: posts.slug,
        category: posts.category,
        subcategory: posts.subcategory,
        folders: posts.folders,
        description: posts.description,
        content: posts.content,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(eq(posts.isActive, true))
      .orderBy(desc(posts.createdAt))
      .limit(limit);

    return result.map((p) => ({
      ...p,
      folders: p.folders || [],
    }));
  }

  async getRecentActiveLite({ limit = 50 }: { limit?: number } = {}): Promise<
    Array<
      Pick<
        PostData,
        | "title"
        | "path"
        | "slug"
        | "category"
        | "subcategory"
        | "folders"
        | "description"
        | "createdAt"
      >
    >
  > {
    const result = await this.db
      .select({
        title: posts.title,
        path: posts.path,
        slug: posts.slug,
        category: posts.category,
        subcategory: posts.subcategory,
        folders: posts.folders,
        description: posts.description,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(eq(posts.isActive, true))
      .orderBy(desc(posts.createdAt))
      .limit(limit);

    return result.map((p) => ({
      ...p,
      folders: p.folders || [],
    }));
  }

  async getRecentPostsCursor(params: {
    limit: number;
    cursor?: { updatedAt: Date; id: number };
  }): Promise<Array<PostData & { updatedAt: Date; id: number }>> {
    const { limit, cursor } = params;
    const whereExpr = cursor
      ? and(
          eq(posts.isActive, true),
          sql`(${posts.updatedAt}, ${posts.id}) < (${cursor.updatedAt}, ${cursor.id})`
        )
      : eq(posts.isActive, true);

    const result = await this.db
      .select({
        title: posts.title,
        path: posts.path,
        slug: posts.slug,
        category: posts.category,
        subcategory: posts.subcategory,
        folders: posts.folders,
        description: posts.description,
        thumbnailUrl: posts.thumbnailUrl,
        updatedAt: posts.updatedAt,
        id: posts.id,
      })
      .from(posts)
      .where(whereExpr)
      .orderBy(desc(posts.updatedAt), desc(posts.id))
      .limit(limit);

    return result.map((p) => ({
      ...p,
      folders: p.folders || [],
    }));
  }

  async getPostId(slug: string) {
    const exists = await this.db
      .select({ id: posts.id })
      .from(posts)
      .where(eq(posts.path, slug))
      .limit(1);

    if (exists.length === 0) {
      return null;
    }

    return exists[0].id;
  }

  /** 동기화가 저장된 글과 GitHub 파일을 비교할 값. 비활성 글도 돌려준다. */
  async getSyncState(path: string): Promise<{
    id: number;
    path: string;
    sha: string | null;
    isActive: boolean;
    content: string | null;
    createdAt: Date;
    updatedAt: Date;
  } | null> {
    const rows = await this.db
      .select({
        id: posts.id,
        path: posts.path,
        sha: posts.sha,
        isActive: posts.isActive,
        content: posts.content,
        createdAt: posts.createdAt,
        updatedAt: posts.updatedAt,
      })
      .from(posts)
      .where(eq(posts.path, path))
      .limit(1);
    return rows[0] ?? null;
  }

  async getPost(
    slug: string,
  ): Promise<{ content: string; post: PostData } | null> {
    const result = await this.db
      .select()
      .from(posts)
      .where(and(eq(posts.path, slug), eq(posts.isActive, true)))
      .limit(1);

    const post = result[0];
    if (!post || !post.content) {
      return null;
    }

    return {
      content: post.content,
      post: {
        title: post.title,
        path: post.path,
        slug: post.slug,
        category: post.category,
        categories: post.categories,
        subcategory: post.subcategory,
        folders: post.folders || [],
        description: post.description,
        thumbnailUrl: post.thumbnailUrl,
        series: post.series,
        seriesOrder: post.seriesOrder,
        createdAt: post.createdAt,
        updatedAt: post.updatedAt,
      },
    };
  }

  async getAllPostPaths(): Promise<string[]> {
    const result = await this.db
      .select({ path: posts.path })
      .from(posts)
      .where(eq(posts.isActive, true));

    return result.map((p) => p.path);
  }

  async getAllPostsForSitemap(): Promise<
    {
      path: string;
      categories: string[];
      content: string | null;
      updatedAt: Date | null;
    }[]
  > {
    return this.db
      .select({
        path: posts.path,
        categories: posts.categories,
        content: posts.content,
        updatedAt: posts.updatedAt,
      })
      .from(posts)
      .where(eq(posts.isActive, true));
  }

  /** 모든 활성 글을 쓴 날짜의 역순으로 돌려준다. */
  async getAllPostsForList(): Promise<PostListRow[]> {
    return this.db
      .select({
        title: posts.title,
        path: posts.path,
        category: posts.category,
        categories: posts.categories,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(eq(posts.isActive, true))
      .orderBy(desc(posts.createdAt), desc(posts.id));
  }

  /** 색인 여부를 판정할 원문을 읽는다. 순서는 보장하지 않는다. */
  async getContentsByPaths(paths: string[]): Promise<(string | null)[]> {
    if (paths.length === 0) return [];
    const rows = await this.db
      .select({ content: posts.content })
      .from(posts)
      .where(and(inArray(posts.path, paths), eq(posts.isActive, true)));
    return rows.map(({ content }) => content);
  }

  async getPostsByPaths(paths: string[]): Promise<PostData[]> {
    if (paths.length === 0) return [];
    const result = await this.db
      .select({
        title: posts.title,
        path: posts.path,
        slug: posts.slug,
        category: posts.category,
        subcategory: posts.subcategory,
        folders: posts.folders,
        description: posts.description,
        thumbnailUrl: posts.thumbnailUrl,
        createdAt: posts.createdAt,
        updatedAt: posts.updatedAt,
      })
      .from(posts)
      .where(and(inArray(posts.path, paths), eq(posts.isActive, true)));
    return result.map((p) => ({ ...p, folders: p.folders || [] }));
  }

  async searchPosts(query: string, limit: number = 20): Promise<PostData[]> {
    const result = await this.findMatches(query, (condition, order) =>
      this.db
        .select({
          title: posts.title,
          path: posts.path,
          slug: posts.slug,
          category: posts.category,
          categories: posts.categories,
          subcategory: posts.subcategory,
          folders: posts.folders,
          description: posts.description,
        })
        .from(posts)
        .where(condition)
        .orderBy(order)
        .limit(limit),
    );

    return result.map((p) => ({
      ...p,
      folders: p.folders || [],
    }));
  }

  /** 검색어에 맞는 모든 글의 경로. 글 목록이 자기 글 가운데 맞는 것만 남기는 데 쓰므로 순서와 개수를 정하지 않는다. */
  async searchPostPaths(query: string): Promise<string[]> {
    const result = await this.findMatches(query, (condition) =>
      this.db.select({ path: posts.path }).from(posts).where(condition),
    );
    return result.map(({ path }) => path);
  }

  /** 검색 인덱스로 찾고, 인덱스가 놓치는 검색어이거나 질의가 실패하면 LIKE 로 찾는다. */
  private async findMatches<T>(
    query: string,
    select: (condition: SQL | undefined, order: SQL) => PromiseLike<T[]>,
  ): Promise<T[]> {
    const searchQuery = query.trim();
    if (!searchQuery) return [];

    const words = searchQuery.split(/\s+/);
    const useFulltextSearch =
      (env.USE_FULLTEXT_SEARCH ?? "true") !== "false" && canUseFulltextSearch(words);

    // FULLTEXT 검색 시도 (MySQL MATCH AGAINST)
    if (useFulltextSearch) {
      try {
        const fulltextQuery = words.map((word) => `+${word}*`).join(" ");
        const match = sql`MATCH(title, content, description) AGAINST(${fulltextQuery} IN BOOLEAN MODE)`;
        return await select(and(eq(posts.isActive, true), match), sql`${match} DESC`);
      } catch (error) {
        log.warn({ err: error instanceof Error ? error : new Error(String(error)) }, "FULLTEXT search failed, falling back to LIKE search");
      }
    }

    // LIKE 검색. 인덱스 검색과 같이 모든 낱말이 든 글을 찾는다.
    const wordConditions = words.map((word) => {
      const searchTerm = `%${escapeLikePattern(word)}%`;
      return or(
        like(posts.title, searchTerm),
        like(posts.content, searchTerm),
        like(posts.description, searchTerm),
      );
    });
    return select(and(eq(posts.isActive, true), ...wordConditions), desc(posts.updatedAt));
  }

  /** 활성 글을 내렸으면 true. 글이 없거나 이미 내려가 있으면 false. */
  async deactive(filePath: string): Promise<boolean> {
    const result = await this.db
      .update(posts)
      .set(DEACTIVATED)
      .where(and(eq(posts.path, filePath), eq(posts.isActive, true)));

    const success = Boolean(result[0].affectedRows === 1);
    return success;
  }

  async deactivateByIds(ids: number[]): Promise<number> {
    if (ids.length === 0) return 0;
    const result = await this.db
      .update(posts)
      .set(DEACTIVATED)
      .where(inArray(posts.id, ids));
    return result[0].affectedRows;
  }

  /**
   * 글을 새 경로로 옮긴다. 옛 글 내리기, 조회수와 댓글 옮기기, 새 글 저장을 한 트랜잭션으로 해서 실패하면 아무것도 바뀌지 않는다.
   * `existingId` 는 새 경로에 이미 있는 행이다. 활성인 옛 글을 내렸으면 true 를 돌려준다.
   * 두 경로는 서로 다른 행이어야 한다. DB 가 같다고 보는 경로(대소문자만 다른 경로)를 넘기면 조회수가 지워진다.
   */
  async movePost(fromPath: string, post: NewPost, existingId?: number): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const repo = new PostRepository(tx);
      const deactivated = await repo.deactive(fromPath);
      await repo.moveVisitsAndComments(fromPath, post.path);
      if (existingId === undefined) await repo.create(post);
      else await repo.update(existingId, post);
      return deactivated;
    });
  }

  /** 옛 경로에 남은 것이 없으면 아무것도 바꾸지 않는다. 트랜잭션 안에서 부른다. */
  private async moveVisitsAndComments(fromPath: string, toPath: string): Promise<void> {
    const [stat] = await this.db
      .select({ visitCount: visitStats.visitCount, updatedAt: visitStats.updatedAt })
      .from(visitStats)
      .where(eq(visitStats.pagePath, fromPath))
      .for("update");
    if (stat) {
      // updated_at 은 마지막 방문 시각이다. 넣지 않으면 옮긴 시각으로 바뀌므로 두 행 가운데 늦은 값을 넣는다.
      const { visitCount, updatedAt } = visitStats;
      await this.db
        .insert(visitStats)
        .values({ pagePath: toPath, ...stat })
        .onDuplicateKeyUpdate({
          set: {
            visitCount: sql`${visitCount} + VALUES(${visitCount})`,
            updatedAt: sql`GREATEST(COALESCE(${updatedAt}, VALUES(${updatedAt})), COALESCE(VALUES(${updatedAt}), ${updatedAt}))`,
          },
        });
      await this.db.delete(visitStats).where(eq(visitStats.pagePath, fromPath));
    }
    await this.db
      .update(visitLogs)
      .set({ pagePath: toPath })
      .where(eq(visitLogs.pagePath, fromPath));
    // ON UPDATE 컬럼이라 제 값을 다시 넣지 않으면 댓글을 고친 시각이 옮긴 시각으로 바뀐다.
    await this.db
      .update(comments)
      .set({ postSlug: toPath, updatedAt: sql`${comments.updatedAt}` })
      .where(eq(comments.postSlug, fromPath));
  }

  /** 태그가 달린 모든 활성 글을 쓴 날짜의 역순으로 돌려준다. */
  async getPostsByTag(tag: string): Promise<PostListRow[]> {
    const normalized = normalizeTag(tag);
    return this.db
      .select({
        title: posts.title,
        path: posts.path,
        category: posts.category,
        categories: posts.categories,
        createdAt: posts.createdAt,
      })
      .from(posts)
      .where(
        and(
          eq(posts.isActive, true),
          sql`JSON_CONTAINS(${posts.tags}, JSON_QUOTE(${normalized}))`,
        ),
      )
      .orderBy(desc(posts.createdAt), desc(posts.id));
  }

  async getCrossCategoryPosts(folderPath: string): Promise<PostData[]> {
    const normalizedFolderPath = folderPath.toLowerCase();
    const escapedFolderPrefix = `${escapeLikePattern(normalizedFolderPath)}/%`;

    const result = await this.db
      .select({
        title: posts.title,
        path: posts.path,
        slug: posts.slug,
        category: posts.category,
        subcategory: posts.subcategory,
        folders: posts.folders,
        description: posts.description,
        thumbnailUrl: posts.thumbnailUrl,
        categories: posts.categories,
      })
      .from(posts)
      .where(
        and(
          eq(posts.isActive, true),
          sql`JSON_CONTAINS(LOWER(CAST(${posts.categories} AS CHAR)), JSON_QUOTE(${normalizedFolderPath}))`,
          // 위 JSON_CONTAINS 와 같이 양쪽을 소문자로 맞춘다.
          // collation 의 대소문자 무시 동작에 기대면 컬럼 collation 이 바뀔 때 이 조건만 조용히 회귀한다.
          sql`LOWER(${posts.path}) NOT LIKE ${escapedFolderPrefix} ESCAPE '\\\\'`,
        ),
      )
      .orderBy(asc(posts.title));
    return result.map((p) => ({ ...p, folders: p.folders || [] }));
  }

  async countPostsByTag(tag: string): Promise<number> {
    const normalized = normalizeTag(tag);
    const [{ count }] = await this.db
      .select({ count: sql<string>`count(*)` })
      .from(posts)
      .where(
        and(
          eq(posts.isActive, true),
          sql`JSON_CONTAINS(${posts.tags}, JSON_QUOTE(${normalized}))`,
        ),
      );
    return Number(count);
  }

  async create(newPost: NewPost) {
    // DB 기본값은 DB 서버의 시간대로 저장된다. 읽을 때는 UTC 로 해석하므로 앱이 시각을 넣는다.
    const now = new Date();
    await this.db.insert(posts).values({
      ...newPost,
      createdAt: newPost.createdAt ?? now,
      updatedAt: newPost.updatedAt ?? now,
    });
  }

  async update(postId: number, newPost: UpdatePost) {
    await this.db
      .update(posts)
      .set({ ...newPost, updatedAt: newPost.updatedAt ?? new Date() })
      .where(eq(posts.id, postId));
  }

  async getAllForSync(): Promise<
    Array<{ id: number; path: string; sha: string | null; isActive: boolean }>
  > {
    return this.db
      .select({
        id: posts.id,
        path: posts.path,
        sha: posts.sha,
        isActive: posts.isActive,
      })
      .from(posts);
  }

  async getDistinctActiveCategoryCount(): Promise<number> {
    const result = await this.db
      .select({ count: sql<string>`COUNT(DISTINCT ${posts.category})` })
      .from(posts)
      .where(eq(posts.isActive, true));
    return Number(result[0]?.count ?? 0);
  }

  async getLastActiveUpdatedAt(): Promise<Date | null> {
    const result = await this.db
      .select({ maxUpdatedAt: sql<Date | null>`MAX(${posts.updatedAt})` })
      .from(posts)
      .where(eq(posts.isActive, true));
    return result[0]?.maxUpdatedAt ?? null;
  }

  async getAllWithContent(): Promise<
    Array<{
      id: number;
      path: string;
      title: string;
      description: string | null;
      content: string | null;
      updatedAt: Date;
    }>
  > {
    return this.db
      .select({
        id: posts.id,
        path: posts.path,
        title: posts.title,
        description: posts.description,
        content: posts.content,
        updatedAt: posts.updatedAt,
      })
      .from(posts);
  }

  async getActiveMentionSources(): Promise<
    Array<{
      path: string;
      title: string;
      content: string | null;
      updatedAt: Date;
    }>
  > {
    return this.db
      .select({
        path: posts.path,
        title: posts.title,
        content: posts.content,
        updatedAt: posts.updatedAt,
      })
      .from(posts)
      .where(eq(posts.isActive, true));
  }

  async getActiveMentionSource(path: string): Promise<{
    path: string;
    title: string;
    content: string | null;
    updatedAt: Date;
  } | null> {
    const rows = await this.db
      .select({
        path: posts.path,
        title: posts.title,
        content: posts.content,
        updatedAt: posts.updatedAt,
      })
      .from(posts)
      .where(and(eq(posts.path, path), eq(posts.isActive, true)))
      .limit(1);
    return rows[0] ?? null;
  }

  async getCategoryStats(): Promise<
    Array<{ category: string; count: number }>
  > {
    const result = await this.db
      .select({
        category: posts.category,
        count: sql<number>`count(*)`.as("count"),
      })
      .from(posts)
      .where(eq(posts.isActive, true))
      .groupBy(posts.category);

    return result.map((r) => ({
      category: r.category,
      count: Number(r.count),
    }));
  }

  async getActivePostCount(): Promise<number> {
    const result = await this.db
      .select({ count: sql<string>`count(*)` })
      .from(posts)
      .where(eq(posts.isActive, true));
    return Number(result[0]?.count ?? 0);
  }

  async getPostsBySeries(series: string): Promise<PostData[]> {
    const result = await this.db
      .select({
        title: posts.title,
        path: posts.path,
        slug: posts.slug,
        category: posts.category,
        subcategory: posts.subcategory,
        folders: posts.folders,
        description: posts.description,
        thumbnailUrl: posts.thumbnailUrl,
        series: posts.series,
        seriesOrder: posts.seriesOrder,
      })
      .from(posts)
      .where(and(eq(posts.isActive, true), eq(posts.series, series)))
      .orderBy(asc(posts.seriesOrder));

    return result.map((p) => ({
      ...p,
      folders: p.folders || [],
    }));
  }

  async getSeriesNeighbors(
    post: PostData,
  ): Promise<{ prev: PostData | null; next: PostData | null; total: number }> {
    if (!post.series || post.seriesOrder == null) {
      return { prev: null, next: null, total: 0 };
    }
    const all = await this.getPostsBySeries(post.series);
    const idx = all.findIndex((p) => p.path === post.path);
    if (idx === -1) return { prev: null, next: null, total: all.length };
    return {
      prev: idx > 0 ? all[idx - 1] : null,
      next: idx < all.length - 1 ? all[idx + 1] : null,
      total: all.length,
    };
  }

  async getRelatedPosts(slug: string, limit = 4): Promise<PostData[]> {
    try {
      const current = await this.db
        .select({ id: posts.id, category: posts.category, tags: posts.tags })
        .from(posts)
        .where(and(eq(posts.path, slug), eq(posts.isActive, true)))
        .limit(1);

      const cur = current[0];
      if (!cur) return [];

      const currentTags = cur.tags ?? [];

      // limit 의 4배까지 후보를 fetch 한 뒤 태그 교집합 점수로 재정렬.
      // 점수 동점은 createdAt desc (stable sort) 로 자연 정렬.
      const candidates = await this.db
        .select({
          title: posts.title,
          path: posts.path,
          slug: posts.slug,
          category: posts.category,
          subcategory: posts.subcategory,
          folders: posts.folders,
          description: posts.description,
          thumbnailUrl: posts.thumbnailUrl,
          series: posts.series,
          seriesOrder: posts.seriesOrder,
          createdAt: posts.createdAt,
          updatedAt: posts.updatedAt,
          tags: posts.tags,
        })
        .from(posts)
        .where(
          and(
            eq(posts.isActive, true),
            eq(posts.category, cur.category),
            ne(posts.id, cur.id),
          ),
        )
        .orderBy(desc(posts.createdAt))
        .limit(limit * 4);

      const scored = candidates.map((p) => ({
        post: p,
        score: tagIntersectionSize(p.tags ?? [], currentTags),
      }));

      scored.sort((a, b) => b.score - a.score);

      return scored.slice(0, limit).map(({ post: p }) => ({
        title: p.title,
        path: p.path,
        slug: p.slug,
        category: p.category,
        subcategory: p.subcategory,
        folders: p.folders || [],
        description: p.description,
        thumbnailUrl: p.thumbnailUrl,
        series: p.series,
        seriesOrder: p.seriesOrder,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));
    } catch (error) {
      log.error(
        { err: error instanceof Error ? error : new Error(String(error)) },
        "getRelatedPosts failed",
      );
      return [];
    }
  }

  async getAllSeries(
    limit?: number,
  ): Promise<Array<SeriesInfo & { firstPost: Pick<PostData, "thumbnailUrl"> }>> {
    const baseQuery = this.db
      .select({
        series: posts.series,
        postCount: sql<string>`count(*)`,
        latestUpdatedAt: sql<Date | null>`max(${posts.updatedAt})`,
        minSeriesOrder: sql<number>`min(${posts.seriesOrder})`,
      })
      .from(posts)
      .where(and(eq(posts.isActive, true), isNotNull(posts.series)))
      .groupBy(posts.series)
      .orderBy(sql`max(${posts.updatedAt}) desc`);

    const aggregates =
      typeof limit === "number" ? await baseQuery.limit(limit) : await baseQuery;
    if (aggregates.length === 0) return [];

    const tuples = aggregates.map(
      (a) => sql`(${a.series}, ${a.minSeriesOrder})`,
    );

    const firstPosts = await this.db
      .select({
        title: posts.title,
        description: posts.description,
        category: posts.category,
        slug: posts.slug,
        path: posts.path,
        thumbnailUrl: posts.thumbnailUrl,
        series: posts.series,
        seriesOrder: posts.seriesOrder,
      })
      .from(posts)
      .where(
        and(
          eq(posts.isActive, true),
          sql`(${posts.series}, ${posts.seriesOrder}) IN (${sql.join(tuples, sql`, `)})`,
        ),
      );

    const firstPostByName = new Map(
      firstPosts.flatMap((p) => (p.series === null ? [] : [[p.series, p] as const])),
    );

    return aggregates.flatMap((a) => {
      if (a.series === null) return [];
      const first = firstPostByName.get(a.series);
      if (!first) return [];
      return [
        {
          name: a.series,
          postCount: Number(a.postCount),
          latestUpdatedAt: a.latestUpdatedAt,
          firstPost: {
            title: first.title,
            description: first.description,
            category: first.category,
            slug: first.slug,
            path: first.path,
            thumbnailUrl: first.thumbnailUrl,
          },
        },
      ];
    });
  }

  async countSeries(): Promise<number> {
    const [{ count }] = await this.db
      .select({ count: sql<string>`count(distinct ${posts.series})` })
      .from(posts)
      .where(and(eq(posts.isActive, true), isNotNull(posts.series)));
    return Number(count);
  }
}
