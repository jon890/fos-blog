import { eq, like } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PostRepository } from "@/infra/db/repositories/PostRepository";
import { comments, posts, visitStats } from "@/infra/db/schema";
import { createTestDatabase, migrateTestDatabase } from "@/infra/db/test-utils";
import { extractDescription } from "@/lib/markdown";
import { rewriteImagePaths } from "@/infra/github/image-rewrite";
import type { ChangedFile } from "@/infra/github/api";
import {
  mergeCategories,
  parsePath,
  PostSyncService,
  resolveFrontMatterMeta,
  warnUnknownFrontMatterCategories,
} from "./PostSyncService";

const loggerMock = vi.hoisted(() => ({
  warn: vi.fn(),
  info: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  default: { child: () => loggerMock },
}));

/** 원문을 비교하지 않는 테스트에서 저장된 글에 채울 값. */
const storedSource = {
  content: null,
  createdAt: new Date("2026-01-01T03:04:05Z"),
  updatedAt: new Date("2026-01-02T03:04:05Z"),
};

function makeMocks() {
  const postRepo: ConstructorParameters<typeof PostSyncService>[0] = {
    create: vi.fn().mockResolvedValue(undefined),
    deactive: vi.fn().mockResolvedValue(false),
    deactivateByIds: vi.fn().mockResolvedValue(0),
    getAllForSync: vi.fn().mockResolvedValue([]),
    getAllWithContent: vi.fn().mockResolvedValue([]),
    getPostId: vi.fn().mockResolvedValue(null),
    getSyncState: vi.fn().mockResolvedValue(null),
    movePost: vi.fn().mockResolvedValue(true),
    update: vi.fn().mockResolvedValue(undefined),
  };
  const githubApi: ConstructorParameters<typeof PostSyncService>[1] = {
    getRepositoryFolderPaths: vi.fn().mockResolvedValue(new Set()),
    getDirectoryContents: vi.fn().mockResolvedValue([]),
    getFileContent: vi.fn().mockResolvedValue(null),
    getFileCommitDates: vi.fn().mockResolvedValue(null),
  };
  return { postRepo, githubApi };
}

describe("PostSyncService", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("syncAll은 재귀 탐색 결과를 한 upsert 경로로 저장하고 변경 경로를 반환한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getDirectoryContents)
      .mockResolvedValueOnce([
        { name: "AI", path: "AI", sha: "dir-sha", type: "dir" },
      ])
      .mockResolvedValueOnce([
        { name: "intro.md", path: "AI/intro.md", sha: "new-sha", type: "file" },
      ]);
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "# 새 제목\n\n본문",
      sha: "new-sha",
    });

    const result = await new PostSyncService(postRepo, githubApi).syncAll(
      "head-sha",
    );

    expect(githubApi.getRepositoryFolderPaths).toHaveBeenCalledOnce();
    expect(githubApi.getRepositoryFolderPaths).toHaveBeenCalledWith("head-sha");
    expect(postRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ path: "AI/intro.md", title: "새 제목" }),
    );
    expect(result).toEqual({
      added: 1,
      updated: 0,
      deleted: 0,
      changedPosts: [{ path: "AI/intro.md", operation: "upsert" }],
      titles: { total: 0, updated: 0, skipped: 0 },
      descriptions: { total: 0, updated: 0, skipped: 0 },
    });
  });

  it("syncAll은 SHA가 같은 글을 건너뛰고 사라진 활성 글을 delete로 반환한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getDirectoryContents).mockResolvedValue([
      { name: "keep.md", path: "AI/keep.md", sha: "same-sha", type: "file" },
    ]);
    vi.mocked(postRepo.getAllForSync).mockResolvedValue([
      { id: 1, path: "AI/keep.md", sha: "same-sha", isActive: true },
      { id: 2, path: "AI/gone.md", sha: "old-sha", isActive: true },
    ]);
    vi.mocked(postRepo.deactivateByIds).mockResolvedValue(1);

    const result = await new PostSyncService(postRepo, githubApi).syncAll(
      "head-sha",
    );

    expect(githubApi.getFileContent).not.toHaveBeenCalled();
    expect(postRepo.deactivateByIds).toHaveBeenCalledWith([2]);
    expect(result.changedPosts).toEqual([
      { path: "AI/gone.md", operation: "delete" },
    ]);
  });

  it("syncChanged는 rename의 이전 경로 delete와 새 경로 upsert를 반환한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(postRepo.deactive).mockResolvedValue(true);
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "# Renamed",
      sha: "rename-sha",
    });

    const result = await new PostSyncService(postRepo, githubApi).syncChanged(
      [
        {
          status: "renamed",
          filename: "AI/new.md",
          previous_filename: "AI/old.md",
        },
      ],
      "head-sha",
    );

    expect(githubApi.getRepositoryFolderPaths).toHaveBeenCalledOnce();
    expect(result).toMatchObject({
      added: 1,
      updated: 0,
      deleted: 1,
      titles: { total: 0, updated: 0, skipped: 0 },
      descriptions: { total: 0, updated: 0, skipped: 0 },
    });
    expect(result.changedPosts).toEqual([
      { path: "AI/old.md", operation: "delete" },
      { path: "AI/new.md", operation: "upsert" },
    ]);
  });

  it("증분 동기화에서 글을 내리면 뒤 단계가 실패해도 변경을 알린다", async () => {
    const { postRepo, githubApi } = makeMocks();
    const onPostsChanged = vi.fn();
    vi.mocked(postRepo.deactive).mockResolvedValue(true);
    vi.mocked(postRepo.getAllWithContent).mockRejectedValue(new Error("실패"));

    const sync = new PostSyncService(postRepo, githubApi, {
      onPostsChanged,
    }).syncChanged([{ status: "removed", filename: "AI/gone.md" }], "head-sha");

    await expect(sync).rejects.toThrow("실패");
    expect(onPostsChanged).toHaveBeenCalledOnce();
  });

  it("전체 동기화에서 사라진 글을 내리면 뒤 단계가 실패해도 변경을 알린다", async () => {
    const { postRepo, githubApi } = makeMocks();
    const onPostsChanged = vi.fn();
    vi.mocked(postRepo.getAllForSync).mockResolvedValue([
      { id: 2, path: "AI/gone.md", sha: "old-sha", isActive: true },
    ]);
    vi.mocked(postRepo.deactivateByIds).mockResolvedValue(1);
    vi.mocked(postRepo.getAllWithContent).mockRejectedValue(new Error("실패"));

    const sync = new PostSyncService(postRepo, githubApi, {
      onPostsChanged,
    }).syncAll("head-sha");

    await expect(sync).rejects.toThrow("실패");
    expect(onPostsChanged).toHaveBeenCalledOnce();
  });

  it("이름이 바뀐 글의 이전 경로를 내릴 때도 변경을 알린다", async () => {
    const { postRepo, githubApi } = makeMocks();
    const onPostsChanged = vi.fn();
    vi.mocked(postRepo.deactive).mockResolvedValue(true);

    await new PostSyncService(postRepo, githubApi, {
      onPostsChanged,
    }).syncChanged(
      [
        {
          status: "renamed",
          filename: "AI/new.md",
          previous_filename: "AI/old.md",
        },
      ],
      "head-sha",
    );

    expect(onPostsChanged).toHaveBeenCalledOnce();
  });

  it.each([
    ["새 글을 추가하면", null],
    ["기존 글을 수정하면", { id: 7, path: "AI/new.md", sha: "old-sha", isActive: true, ...storedSource }],
    ["내려간 글을 되살리면", { id: 7, path: "AI/new.md", sha: "sha", isActive: false, ...storedSource }],
  ])("%s 뒤 단계가 실패해도 변경을 알린다", async (_name, state) => {
    const { postRepo, githubApi } = makeMocks();
    const onPostsChanged = vi.fn();
    vi.mocked(postRepo.getSyncState).mockResolvedValue(state);
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "# 제목",
      sha: "sha",
    });
    vi.mocked(postRepo.getAllWithContent).mockRejectedValue(new Error("실패"));

    const sync = new PostSyncService(postRepo, githubApi, {
      onPostsChanged,
    }).syncChanged([{ status: "added", filename: "AI/new.md" }], "head-sha");

    await expect(sync).rejects.toThrow("실패");
    expect(onPostsChanged).toHaveBeenCalledOnce();
  });

  it("이미 저장한 글을 다시 처리하면 변경은 알리지 않고 역참조 정리 대상에는 남긴다", async () => {
    const { postRepo, githubApi } = makeMocks();
    const onPostsChanged = vi.fn();
    vi.mocked(postRepo.getSyncState).mockResolvedValue({
      id: 7,
      path: "AI/a.md",
      sha: "sha",
      isActive: true,
      ...storedSource,
    });
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "# 제목",
      sha: "sha",
    });

    const result = await new PostSyncService(postRepo, githubApi, {
      onPostsChanged,
    }).syncChanged([{ status: "modified", filename: "AI/a.md" }], "head-sha");

    expect(result.changedPosts).toEqual([
      { path: "AI/a.md", operation: "upsert" },
    ]);
    expect(onPostsChanged).not.toHaveBeenCalled();
  });

  it("이미 내려간 글을 다시 처리하면 변경은 알리지 않고 역참조 정리 대상에는 남긴다", async () => {
    const { postRepo, githubApi } = makeMocks();
    const onPostsChanged = vi.fn();

    const result = await new PostSyncService(postRepo, githubApi, {
      onPostsChanged,
    }).syncChanged([{ status: "removed", filename: "AI/gone.md" }], "head-sha");

    expect(result.deleted).toBe(0);
    expect(result.changedPosts).toEqual([
      { path: "AI/gone.md", operation: "delete" },
    ]);

    expect(onPostsChanged).not.toHaveBeenCalled();
  });

  it("syncChanged는 README removed 이벤트도 기존 동작대로 비활성화한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(postRepo.deactive).mockResolvedValue(true);

    const result = await new PostSyncService(postRepo, githubApi).syncChanged(
      [{ status: "removed", filename: "AI/README.md" }],
      "head-sha",
    );

    expect(postRepo.deactive).toHaveBeenCalledWith("AI/README.md");
    expect(result.changedPosts).toEqual([
      { path: "AI/README.md", operation: "delete" },
    ]);
  });

  it("실제 폴더와 정적 meta category는 경고 없이 저장한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getRepositoryFolderPaths).mockResolvedValue(
      new Set(["AI", "AI/RAG"]),
    );
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "---\ncategories: [AI/RAG, database/legacy]\n---\n# 제목",
      sha: "sha",
    });

    await new PostSyncService(postRepo, githubApi).syncChanged(
      [{ status: "added", filename: "AI/intro.md" }],
      "head-sha",
    );

    expect(loggerMock.warn).not.toHaveBeenCalled();
    expect(postRepo.create).toHaveBeenCalledOnce();
  });

  it("없는 category는 한 번 경고하지만 새 글을 저장한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "---\ncategories: [unknown/path, unknown/path]\n---\n# 제목",
      sha: "sha",
    });

    await new PostSyncService(postRepo, githubApi).syncChanged(
      [{ status: "added", filename: "AI/intro.md" }],
      "head-sha",
    );

    expect(loggerMock.warn).toHaveBeenCalledWith(
      { path: "AI/intro.md", categories: ["unknown/path"] },
      "frontmatter categories 에 알려지지 않은 category key 포함",
    );
    expect(postRepo.create).toHaveBeenCalledOnce();
  });

  it("대소문자가 다른 실제 폴더는 경고하지만 기존 글을 갱신한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getRepositoryFolderPaths).mockResolvedValue(
      new Set(["Study/RAG"]),
    );
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "---\ncategories: [study/RAG]\n---\n# 제목",
      sha: "sha",
    });
    vi.mocked(postRepo.getSyncState).mockResolvedValue({
      id: 7,
      path: "AI/intro.md",
      sha: "old-sha",
      isActive: true,
      ...storedSource,
    });

    await new PostSyncService(postRepo, githubApi).syncChanged(
      [{ status: "modified", filename: "AI/intro.md" }],
      "head-sha",
    );

    expect(loggerMock.warn).toHaveBeenCalledWith(
      { path: "AI/intro.md", categories: ["study/RAG"] },
      "frontmatter categories 에 알려지지 않은 category key 포함",
    );
    expect(postRepo.update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ categories: ["AI", "study/RAG"] }),
    );
  });

  it("원본 frontmatter thumbnail을 raw URL로 정규화해 새 글에 저장한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "---\nthumbnail: ./images/cover 01.webp\n---\n# 제목",
      sha: "sha",
    });

    await new PostSyncService(postRepo, githubApi).syncChanged(
      [{ status: "added", filename: "AI/intro.md" }],
      "head-sha",
    );

    expect(postRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({
        thumbnailUrl:
          "https://raw.githubusercontent.com/jon890/fos-study/main/AI/images/cover%2001.webp",
      }),
    );
  });

  it("유효하지 않은 thumbnail은 null로 기존 글에 저장하고 upsert는 계속한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(postRepo.getSyncState).mockResolvedValue({
      id: 7,
      path: "AI/intro.md",
      sha: "old-sha",
      isActive: true,
      ...storedSource,
    });
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "---\nthumbnail: https://example.com/cover.png\n---\n# 제목",
      sha: "sha",
    });

    await new PostSyncService(postRepo, githubApi).syncChanged(
      [{ status: "modified", filename: "AI/intro.md" }],
      "head-sha",
    );

    expect(postRepo.update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ thumbnailUrl: null }),
    );
  });

  it("폴더 조회 실패는 category 경고 없이 글을 저장한다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getRepositoryFolderPaths).mockResolvedValue(null);
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "---\ncategories: [unknown/path]\n---\n# 제목",
      sha: "sha",
    });

    await new PostSyncService(postRepo, githubApi).syncChanged(
      [{ status: "added", filename: "AI/intro.md" }],
      "head-sha",
    );

    expect(loggerMock.warn).not.toHaveBeenCalled();
    expect(postRepo.create).toHaveBeenCalledOnce();
  });

  it("refreshDerivedFields는 달라진 제목과 요약만 한 번에 보정하고 수정일은 지킨다", async () => {
    const { postRepo, githubApi } = makeMocks();
    const updatedAt = new Date("2026-01-02T03:04:05Z");
    vi.mocked(postRepo.getAllWithContent).mockResolvedValue([
      {
        id: 1,
        path: "title.md",
        title: "이전 제목",
        description: "같은 요약",
        content: "# 새 제목\n\n같은 요약",
        updatedAt,
      },
      {
        id: 2,
        path: "description.md",
        title: "같은 제목",
        description: "이전 요약",
        content: "# 같은 제목\n\n새 요약",
        updatedAt,
      },
      {
        id: 3,
        path: "both.md",
        title: "이전 제목",
        description: "이전 요약",
        content: "# 새 제목\n\n새 요약",
        updatedAt,
      },
      {
        id: 4,
        path: "same.md",
        title: "같은 제목",
        description: "같은 요약",
        content: "# 같은 제목\n\n같은 요약",
        updatedAt,
      },
      {
        id: 5,
        path: "empty.md",
        title: "제목",
        description: "요약",
        content: null,
        updatedAt,
      },
    ]);

    const result = await new PostSyncService(
      postRepo,
      githubApi,
    ).refreshDerivedFields();

    expect(result).toEqual({
      total: 5,
      titles: { updated: 2, skipped: 3 },
      descriptions: { updated: 2, skipped: 3 },
    });
    expect(postRepo.getAllWithContent).toHaveBeenCalledOnce();
    expect(postRepo.update).toHaveBeenCalledTimes(3);
    expect(postRepo.update).toHaveBeenNthCalledWith(1, 1, {
      title: "새 제목",
      updatedAt,
    });
    expect(postRepo.update).toHaveBeenNthCalledWith(2, 2, {
      description: "새 요약",
      updatedAt,
    });
    expect(postRepo.update).toHaveBeenNthCalledWith(3, 3, {
      title: "새 제목",
      description: "새 요약",
      updatedAt,
    });
  });
});

type StoredPost = {
  id: number;
  path: string;
  slug: string;
  sha: string | null;
  isActive: boolean;
  content: string | null;
  createdAt: Date;
  updatedAt: Date;
  description?: string | null;
};

/** 운영 DB처럼 경로의 대소문자를 구분하지 않는 저장소. visits 는 경로마다의 조회수다. */
function makeCaseInsensitivePostRepo(rows: StoredPost[], visits = new Map<string, number>()) {
  const find = (path: string) =>
    rows.find((row) => row.path.toLowerCase() === path.toLowerCase());
  const postRepo: ConstructorParameters<typeof PostSyncService>[0] = {
    create: async (post) => {
      if (find(post.path)) throw new Error(`Duplicate entry '${post.path}'`);
      rows.push({
        id: rows.length + 1,
        path: post.path,
        slug: post.slug,
        sha: post.sha ?? null,
        isActive: true,
        content: post.content ?? null,
        createdAt: post.createdAt ?? new Date(),
        updatedAt: post.updatedAt ?? new Date(),
      });
    },
    deactive: async (path) => {
      const row = find(path);
      if (!row?.isActive) return false;
      row.isActive = false;
      return true;
    },
    deactivateByIds: async (ids) => {
      const targets = rows.filter((row) => ids.includes(row.id));
      targets.forEach((row) => (row.isActive = false));
      return targets.length;
    },
    getAllForSync: async () => rows.map((row) => ({ ...row })),
    getAllWithContent: async () => [],
    getPostId: async (path) => find(path)?.id ?? null,
    getSyncState: async (path) => {
      const row = find(path);
      return row ? { ...row } : null;
    },
    // 트랜잭션처럼 중간에 실패하면 모두 되돌린다.
    movePost: async (fromPath, post, existingId) => {
      const before = { rows: rows.map((row) => ({ ...row })), visits: [...visits] };
      try {
        const deactivated = await postRepo.deactive(fromPath);
        const count = visits.get(fromPath);
        if (count !== undefined) {
          visits.set(post.path, (visits.get(post.path) ?? 0) + count);
          visits.delete(fromPath);
        }
        if (existingId === undefined) await postRepo.create(post);
        else await postRepo.update(existingId, post);
        return deactivated;
      } catch (error) {
        rows.splice(0, rows.length, ...before.rows);
        visits.clear();
        before.visits.forEach(([path, count]) => visits.set(path, count));
        throw error;
      }
    },
    update: async (id, values) => {
      Object.assign(rows.find((row) => row.id === id) ?? {}, values);
    },
  };
  return postRepo;
}

describe("PostSyncService 글 유실 방지", () => {
  const renamedPost = {
    id: 1,
    path: "AI/intro.md",
    slug: "AI/intro.md",
    sha: "same-sha",
    isActive: true,
    content: "# 소개",
    createdAt: new Date("2026-01-01T03:04:05Z"),
    updatedAt: new Date("2026-01-02T03:04:05Z"),
  };

  function makeGithubApi(path: string) {
    const { githubApi } = makeMocks();
    vi.mocked(githubApi.getDirectoryContents).mockResolvedValue([
      { name: "intro.md", path, sha: "same-sha", type: "file" },
    ]);
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: "# 소개",
      sha: "same-sha",
    });
    return githubApi;
  }

  it("전체 동기화는 폴더 이름의 대소문자만 바뀐 글을 비활성화하지 않고 새 경로로 옮긴다", async () => {
    const rows: StoredPost[] = [
      { ...renamedPost, path: "ai/intro.md", slug: "ai/intro.md" },
    ];
    const onPostsChanged = vi.fn();
    const service = new PostSyncService(
      makeCaseInsensitivePostRepo(rows),
      makeGithubApi("AI/intro.md"),
      { onPostsChanged },
    );

    const result = await service.syncAll("head-sha");

    expect(rows).toMatchObject([renamedPost]);
    expect(result.deleted).toBe(0);
    // sha 가 같아도 주소가 바뀌었으므로 캐시를 비우도록 알린다.
    expect(onPostsChanged).toHaveBeenCalledOnce();
  });

  it("증분 동기화는 대소문자만 바뀐 rename의 새 경로를 저장한다", async () => {
    const rows: StoredPost[] = [
      { ...renamedPost, path: "ai/intro.md", slug: "ai/intro.md" },
    ];

    await new PostSyncService(
      makeCaseInsensitivePostRepo(rows),
      makeGithubApi("AI/intro.md"),
    ).syncChanged(
      [
        {
          status: "renamed",
          filename: "AI/intro.md",
          previous_filename: "ai/intro.md",
        },
      ],
      "head-sha",
    );

    expect(rows).toMatchObject([renamedPost]);
  });

  it("대소문자만 바뀐 글이 추가와 삭제로 나뉘어 와도 글을 남긴다", async () => {
    const rows: StoredPost[] = [
      { ...renamedPost, path: "ai/intro.md", slug: "ai/intro.md" },
    ];

    await new PostSyncService(
      makeCaseInsensitivePostRepo(rows),
      makeGithubApi("AI/intro.md"),
    ).syncChanged(
      [
        { status: "added", filename: "AI/intro.md" },
        { status: "removed", filename: "ai/intro.md" },
      ],
      "head-sha",
    );

    expect(rows).toMatchObject([renamedPost]);
  });

  it("이름을 바꾼 글의 조회가 실패하면 옛 글을 비활성화하지 않는다", async () => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getFileContent)
      .mockResolvedValueOnce({ content: "# A", sha: "a" })
      .mockRejectedValueOnce(new Error("HTTP 403"));

    await expect(
      new PostSyncService(postRepo, githubApi).syncChanged(
        ["a.md", "b.md"].map((name) => ({
          status: "renamed" as const,
          filename: `new/${name}`,
          previous_filename: `old/${name}`,
        })),
        "head-sha",
      ),
    ).rejects.toThrow("HTTP 403");

    expect(postRepo.deactive).not.toHaveBeenCalled();
    expect(postRepo.create).not.toHaveBeenCalled();
  });

  it("전체 동기화는 내용이 그대로여도 비활성화돼 있던 글을 되살린다", async () => {
    const rows: StoredPost[] = [{ ...renamedPost, isActive: false }];

    const result = await new PostSyncService(
      makeCaseInsensitivePostRepo(rows),
      makeGithubApi("AI/intro.md"),
    ).syncAll("head-sha");

    expect(rows).toMatchObject([renamedPost]);
    expect(result.changedPosts).toEqual([
      { path: "AI/intro.md", operation: "upsert" },
    ]);
  });

  it.each([
    ["목록을 여러 줄로 쓴 categories", "categories:\n  - AI/RAG\n  - java", ["AI", "AI/RAG", "java"]],
    ["값 하나만 쓴 categories", "categories: java", ["AI", "java"]],
    ["값이 빈 categories", "categories:", ["AI"]],
  ])("%s 때문에 동기화 전체가 멈추지 않는다", async (_name, line, categories) => {
    const { postRepo, githubApi } = makeMocks();
    vi.mocked(githubApi.getFileContent).mockResolvedValue({
      content: `---\ntitle: 소개\n${line}\n---\n\n본문`,
      sha: "sha",
    });

    await new PostSyncService(postRepo, githubApi).syncChanged(
      [{ status: "added", filename: "AI/intro.md" }],
      "head-sha",
    );

    expect(postRepo.create).toHaveBeenCalledWith(
      expect.objectContaining({ title: "소개", categories }),
    );
  });
});

/** 폴더와 파일을 가진 GitHub. 값이 Error 인 파일은 조회가 실패한다. */
function makeGithubFiles(files: Record<string, string | Error>) {
  const { githubApi } = makeMocks();
  const shaOf = (content: string | Error) => `sha-${String(content).length}`;
  vi.mocked(githubApi.getDirectoryContents).mockImplementation(async () =>
    Object.entries(files).map(([path, content]) => ({
      name: path.split("/").at(-1) ?? path,
      path,
      sha: shaOf(content),
      type: "file",
    })),
  );
  vi.mocked(githubApi.getFileContent).mockImplementation(async (path) => {
    const content = files[path];
    if (content instanceof Error) throw content;
    return content === undefined ? null : { content, sha: shaOf(content) };
  });
  return githubApi;
}

describe("PostSyncService 중간 실패", () => {
  const storedPost = (id: number, path: string): StoredPost => ({
    id,
    path,
    slug: path,
    sha: "old-sha",
    isActive: true,
    content: "# 앞에 저장한 글",
    createdAt: new Date("2026-01-01T03:04:05Z"),
    updatedAt: new Date("2026-01-02T03:04:05Z"),
  });
  const activePaths = (rows: StoredPost[]) =>
    rows.filter((row) => row.isActive).map((row) => row.path);

  it("전체 동기화에서 옮긴 글 하나의 조회가 실패하면 옛 주소만 보이고 다음 동기화가 새 주소로 옮긴다", async () => {
    const rows = [storedPost(1, "old/a.md"), storedPost(2, "old/b.md")];
    const postRepo = makeCaseInsensitivePostRepo(rows);

    await expect(
      new PostSyncService(
        postRepo,
        makeGithubFiles({ "new/a.md": "# A", "new/b.md": new Error("HTTP 403") }),
      ).syncAll("head-sha"),
    ).rejects.toThrow("HTTP 403");
    expect(activePaths(rows)).toEqual(["old/a.md", "old/b.md"]);

    await new PostSyncService(
      postRepo,
      makeGithubFiles({ "new/a.md": "# A", "new/b.md": "# B" }),
    ).syncAll("head-sha");
    expect(activePaths(rows)).toEqual(["new/a.md", "new/b.md"]);
  });

  it("전체 동기화에서 옮긴 글을 저장하다 실패해도 두 주소로 보이지 않고 다음 동기화가 나머지를 저장한다", async () => {
    const rows = [storedPost(1, "old/a.md"), storedPost(2, "old/b.md")];
    const postRepo = makeCaseInsensitivePostRepo(rows);
    const create = postRepo.create;
    vi.spyOn(postRepo, "create")
      .mockImplementationOnce(create)
      .mockRejectedValueOnce(new Error("DB 연결 끊김"));
    const service = new PostSyncService(
      postRepo,
      makeGithubFiles({ "new/a.md": "# A", "new/b.md": "# B" }),
    );

    await expect(service.syncAll("head-sha")).rejects.toThrow("DB 연결 끊김");
    expect(activePaths(rows)).toEqual(["new/a.md"]);

    await service.syncAll("head-sha");
    expect(activePaths(rows)).toEqual(["new/a.md", "new/b.md"]);
  });

  it.each(["전체", "증분"])(
    "%s 동기화에서 제목이 너무 긴 글만 건너뛰고 나머지 글을 저장한다",
    async (mode) => {
      const rows = [storedPost(1, "AI/stored.md")];
      const longTitle = `# ${"가".repeat(501)}`;
      const files = {
        "AI/new.md": longTitle,
        "AI/stored.md": longTitle,
        "AI/ok.md": `# ${"🚀".repeat(500)}`,
      };
      const service = new PostSyncService(
        makeCaseInsensitivePostRepo(rows),
        makeGithubFiles(files),
      );

      const result = await (mode === "전체"
        ? service.syncAll("head-sha")
        : service.syncChanged(
            Object.keys(files).map((filename) => ({ status: "modified", filename })),
            "head-sha",
          ));

      expect(activePaths(rows)).toEqual(["AI/stored.md", "AI/ok.md"]);
      expect(rows[0]).toEqual(storedPost(1, "AI/stored.md"));
      expect(result.changedPosts).toEqual([{ path: "AI/ok.md", operation: "upsert" }]);
      for (const path of ["AI/new.md", "AI/stored.md"]) {
        expect(loggerMock.warn).toHaveBeenCalledWith(
          { path, titleLength: 501, maxLength: 500 },
          expect.stringContaining("제목이 너무 길어"),
        );
      }
    },
  );

  it.each(["전체", "이름 변경", "추가와 삭제"])(
    "경로의 대소문자만 바뀐 글의 제목이 너무 길면 앞에 저장한 글을 내리지 않는다: %s",
    async (mode) => {
      const rows = [storedPost(1, "ai/intro.md")];
      const path = "AI/intro.md";
      const service = new PostSyncService(
        makeCaseInsensitivePostRepo(rows),
        makeGithubFiles({ [path]: `# ${"가".repeat(501)}` }),
      );

      if (mode === "전체") {
        await service.syncAll("head-sha");
      } else {
        await service.syncChanged(
          mode === "이름 변경"
            ? [{ status: "renamed", filename: path, previous_filename: "ai/intro.md" }]
            : [
                { status: "added", filename: path },
                { status: "removed", filename: "ai/intro.md" },
              ],
          "head-sha",
        );
      }

      expect(rows).toEqual([storedPost(1, "ai/intro.md")]);
    },
  );
});

describe.skipIf(process.env.RUN_DB_TESTS !== "1")("PostSyncService MySQL", () => {
  const root = "test-fixtures-sync";
  let fixture: Awaited<ReturnType<typeof createTestDatabase>> | undefined;

  /** 같은 DB 를 쓰는 다른 테스트의 글을 내리거나 고치지 않는다. */
  class FixturePostRepository extends PostRepository {
    override async getAllForSync() {
      return (await super.getAllForSync()).filter((post) => post.path.startsWith(root));
    }
    override async getAllWithContent() {
      return (await super.getAllWithContent()).filter((post) => post.path.startsWith(root));
    }
  }

  const deleteFixtures = async () => {
    const { db } = fixture!;
    await db.delete(posts).where(like(posts.path, `${root}%`));
    await db.delete(visitStats).where(like(visitStats.pagePath, `${root}%`));
    await db.delete(comments).where(like(comments.postSlug, `${root}%`));
  };
  const makeService = (files: Record<string, string | Error>) =>
    new PostSyncService(
      new FixturePostRepository(fixture!.db),
      makeGithubFiles(
        Object.fromEntries(
          Object.entries(files).map(([name, content]) => [`${root}/${name}`, content]),
        ),
      ),
    );
  const sync = (files: Record<string, string | Error>) => makeService(files).syncAll("head-sha");
  const syncRenamed = (from: string, to: string, content: string) =>
    makeService({ [to]: content }).syncChanged(
      [{ status: "renamed", filename: `${root}/${to}`, previous_filename: `${root}/${from}` }],
      "head-sha",
    );
  const readActive = async () => {
    const rows = await fixture!.db
      .select()
      .from(posts)
      .where(like(posts.path, `${root}%`))
      .orderBy(posts.path);
    return rows
      .filter((row) => row.isActive)
      .map((row) => ({ ...row, name: row.path.slice(root.length + 1) }));
  };
  const readActiveNames = async () => (await readActive()).map(({ name }) => name);

  beforeAll(async () => {
    fixture = await createTestDatabase();
    await migrateTestDatabase(fixture);
  }, 30_000);
  beforeEach(deleteFixtures);
  afterAll(async () => {
    if (!fixture) return;
    try {
      await deleteFixtures();
    } finally {
      await fixture.connection.end();
    }
  });

  it("옮긴 글의 조회가 실패해도 두 주소로 보이지 않고 다음 동기화가 이어서 옮긴다", async () => {
    await sync({ "old/a.md": "# A", "old/b.md": "# B" });

    await expect(
      sync({ "new/a.md": "# A", "new/b.md": new Error("HTTP 403") }),
    ).rejects.toThrow("HTTP 403");
    expect(await readActiveNames()).toEqual(["old/a.md", "old/b.md"]);

    await sync({ "new/a.md": "# A", "new/b.md": "# B" });
    expect(await readActiveNames()).toEqual(["new/a.md", "new/b.md"]);
  });

  it("폴더 이름의 대소문자만 바뀐 글은 같은 행에 새 경로로 남는다", async () => {
    await sync({ "ai/a.md": "# A", "gone.md": "# 지울 글" });
    const [before] = await readActive();

    await sync({ "AI/a.md": "# A" });

    expect(await readActive()).toMatchObject([{ id: before.id, name: "AI/a.md" }]);
  });

  it("옮긴 글이 저장된 작성일과 수정일을 그대로 이어받는다", async () => {
    await sync({ "old/a.md": "# A" });
    const [before] = await readActive();
    const createdAt = new Date("2026-03-01T01:02:03Z");
    const updatedAt = new Date("2026-04-01T01:02:03Z");
    await fixture!.db.update(posts).set({ createdAt, updatedAt }).where(eq(posts.id, before.id));

    await sync({ "new/a.md": "# A" });

    expect(await readActive()).toMatchObject([{ name: "new/a.md", createdAt, updatedAt }]);
  });

  describe("옮긴 글의 저장이 실패하면", () => {
    const createdAt = new Date("2026-03-01T01:02:03Z");
    const updatedAt = new Date("2026-04-01T01:02:03Z");

    /** 작성일이 오래되고 조회수와 댓글이 있는 글 */
    async function seed(name: string) {
      const { db } = fixture!;
      const path = `${root}/${name}`;
      await db.update(posts).set({ createdAt, updatedAt }).where(eq(posts.path, path));
      await db.insert(visitStats).values({ pagePath: path, visitCount: 30, updatedAt });
      await db
        .insert(comments)
        .values({ postSlug: path, nickname: "작성자", password: "hash", content: "댓글", updatedAt });
    }
    const failNextSave = () =>
      vi.spyOn(PostRepository.prototype, "create").mockRejectedValueOnce(new Error("DB 연결 끊김"));
    /** 글과 조회수, 댓글이 있는 행 전체 */
    async function readAll() {
      const { db } = fixture!;
      return {
        posts: await db.select().from(posts).where(like(posts.path, `${root}%`)).orderBy(posts.id),
        visits: await db.select().from(visitStats).where(like(visitStats.pagePath, `${root}%`)),
        comments: await db.select().from(comments).where(like(comments.postSlug, `${root}%`)),
      };
    }
    async function expectMovedTo(name: string) {
      const path = `${root}/${name}`;
      expect(await readActive()).toMatchObject([{ name, createdAt, updatedAt }]);
      const { visits, comments: moved } = await readAll();
      expect(visits).toMatchObject([{ pagePath: path, visitCount: 30, updatedAt }]);
      expect(moved).toMatchObject([{ postSlug: path, updatedAt }]);
    }
    afterEach(() => vi.restoreAllMocks());

    it.each(["전체", "증분"])("%s 동기화는 글, 조회수, 댓글을 하나도 바꾸지 않는다", async (mode) => {
      await sync({ "a.md": "# A" });
      await seed("a.md");
      const before = await readAll();
      failNextSave();

      await expect(
        mode === "전체" ? sync({ "b.md": "# A" }) : syncRenamed("a.md", "b.md", "# A"),
      ).rejects.toThrow("DB 연결 끊김");

      expect(await readAll()).toEqual(before);
    });

    it("전에 옮긴 적이 있는 글도 다시 돌린 전체 동기화가 옮긴 글로 알아본다", async () => {
      await sync({ "a.md": "# A" });
      await seed("a.md");
      await sync({ "b.md": "# A" });
      failNextSave();
      await expect(sync({ "c.md": "# A" })).rejects.toThrow("DB 연결 끊김");

      await sync({ "c.md": "# A" });

      await expectMovedTo("c.md");
    });

    it("그사이 파일을 다른 경로로 또 옮겨도 조회수와 댓글이 마지막 경로로 온다", async () => {
      await sync({ "a.md": "# A" });
      await seed("a.md");
      failNextSave();
      await expect(syncRenamed("a.md", "b.md", "# A")).rejects.toThrow("DB 연결 끊김");

      await syncRenamed("a.md", "c.md", "# A");

      await expectMovedTo("c.md");
    });
  });

  it("틀린 시리즈 값은 비우고, 제목이 너무 긴 글만 건너뛰며 나머지 글을 저장한다", async () => {
    const withSeries = (series: string, order: string) =>
      `---\nseries: ${series}\nseriesOrder: ${order}\n---\n# 제목`;

    await sync({
      "1-order.md": withSeries("입문", "20261225001"),
      "2-name.md": withSeries("가".repeat(256), "1"),
      "3-title.md": `# ${"가".repeat(501)}`,
      "4-limit.md": withSeries("🚀".repeat(255), "2147483647"),
      "5-title-limit.md": `# ${"🚀".repeat(500)}`,
    });

    expect(await readActive()).toMatchObject([
      { name: "1-order.md", title: "제목", series: null, seriesOrder: null },
      { name: "2-name.md", title: "제목", series: null, seriesOrder: null },
      { name: "4-limit.md", series: "🚀".repeat(255), seriesOrder: 2147483647 },
      { name: "5-title-limit.md", title: "🚀".repeat(500) },
    ]);
  });
});

describe("PostSyncService 수정일", () => {
  const path = "AI/intro.md";
  const storedDate = new Date("2026-01-02T03:04:05Z");
  const commitDate = new Date("2026-12-01T00:00:00Z");
  const body = "# 소개\n\n본문이다.\n\n![그림](./images/a.png)\n\n---\n\n끝.\n";
  const fields = "title: 소개\ntags: [java]\ncategories: [db]\nseries: 입문\nseriesOrder: 1";
  const withFields = (extra = "") => `---\n${fields}\n${extra}---\n\n${body}`;

  function setup(before: string, after: string, stored: Partial<StoredPost> = {}) {
    const storedPath = stored.path ?? path;
    const row: StoredPost = {
      id: 1,
      path: storedPath,
      slug: storedPath,
      sha: "old-sha",
      isActive: true,
      content: rewriteImagePaths(before, storedPath),
      createdAt: storedDate,
      updatedAt: storedDate,
      ...stored,
    };
    const { githubApi } = makeMocks();
    vi.mocked(githubApi.getDirectoryContents).mockResolvedValue([
      { name: "intro.md", path, sha: "new-sha", type: "file" },
    ]);
    vi.mocked(githubApi.getFileContent).mockResolvedValue({ content: after, sha: "new-sha" });
    vi.mocked(githubApi.getFileCommitDates).mockResolvedValue({
      createdAt: storedDate,
      updatedAt: commitDate,
    });
    const onPostsChanged = vi.fn();
    const postRepo = makeCaseInsensitivePostRepo([row]);
    const service = new PostSyncService(postRepo, githubApi, { onPostsChanged });
    const syncModified = () =>
      service.syncChanged([{ status: "modified", filename: path }], "head-sha");
    return { row, postRepo, service, syncModified, onPostsChanged };
  }

  it.each([
    ["요약을 더하면", withFields(), withFields("description: 새 요약\n")],
    ["요약을 고치면", withFields("description: 옛 요약\n"), withFields("description: 새 요약\n")],
    ["요약을 지우면", withFields("description: 옛 요약\n"), withFields()],
    ["frontmatter 가 없던 글에 요약만 붙이면", body, `---\ndescription: 새 요약\n---\n\n${body}`],
    ["빈 줄로 시작하던 글에 요약만 붙이면", `\n${body}`, `---\ndescription: 새 요약\n---\n${body}`],
    ["요약만 있던 frontmatter 를 통째로 지우면", `---\ndescription: 옛 요약\n---\n\n${body}`, body],
    ["요약만 지우고 빈 frontmatter 를 남기면", `---\ndescription: 옛 요약\n---\n\n${body}`, `---\n---\n\n${body}`],
    ["콜론이 든 요약을 >- 로 여러 줄에 쓰면", withFields(), withFields("description: >-\n  첫 줄: 설명\n  note: 둘째 줄\n")],
    ["빈 줄이 든 요약을 | 로 쓰면", withFields("description: 옛 요약\n"), withFields("description: |\n  첫 줄\n\n  title: 둘째 줄\n")],
    ["따옴표로 감싼 요약을 다음 줄로 이어 쓰면", withFields(), withFields('description: "첫 줄\n  title: 둘째 줄"\n')],
    ["index: false 를 더하면", withFields(), withFields("index: false\n")],
    ["index 값을 바꾸면", withFields("index: false\n"), withFields("index: true\n")],
    ["index: false 를 지우면", withFields("index: false\n"), withFields()],
    ["frontmatter 가 없던 글에 index 만 붙이면", body, `---\nindex: false\n---\n\n${body}`],
    ["대표 이미지만 바꾸면", withFields("thumbnail: ./images/a-thumbnail.jpg\n"), withFields("thumbnail: ./images/a-thumbnail.png\n")],
    ["대표 이미지를 새로 넣으면", withFields(""), withFields("thumbnail: ./images/a-thumbnail.png\n")],
    ["요약과 index 를 함께 바꾸면", withFields("description: 옛 요약\n"), withFields("index: false\ndescription: 새 요약\n")],
  ])("%s 저장된 수정일을 지키고 캐시를 비우도록 알린다", async (_name, before, after) => {
    const { row, syncModified, onPostsChanged } = setup(before, after);

    const result = await syncModified();

    expect(row.updatedAt).toEqual(storedDate);
    expect(row.content).toBe(rewriteImagePaths(after, path));
    expect(row.description).toBe(extractDescription(after));
    expect(result.changedPosts).toEqual([{ path, operation: "upsert" }]);
    expect(onPostsChanged).toHaveBeenCalledOnce();
  });

  it("전체 동기화에서도 요약만 더한 글의 수정일을 지킨다", async () => {
    const { row, service } = setup(withFields(), withFields("description: 새 요약\n"));

    await service.syncAll("head-sha");

    expect(row).toMatchObject({ sha: "new-sha", updatedAt: storedDate });
  });

  const summarized = withFields("description: 새 요약\n");
  it.each([
    ["본문", summarized.replace("본문이다", "고친 본문이다")],
    ["이미지", summarized.replace("a.png", "b.png")],
    ["제목", summarized.replace("title: 소개", "title: 새 소개")],
    ["태그", summarized.replace("[java]", "[java, spring]")],
    ["카테고리", summarized.replace("[db]", "[db, java]")],
    ["시리즈", summarized.replace("series: 입문", "series: 심화")],
    ["시리즈 순서", summarized.replace("seriesOrder: 1", "seriesOrder: 2")],
  ])("요약과 함께 %s도 바뀌면 커밋 시각을 쓴다", async (_name, after) => {
    const { row, syncModified } = setup(withFields(), after);

    await syncModified();

    expect(row.updatedAt).toEqual(commitDate);
  });

  it.each([
    ["본문", "본문이다", "고친 본문이다"],
    ["제목", "title: 소개", "title: 새 소개"],
  ])("index 와 함께 %s도 바뀌면 커밋 시각을 쓴다", async (_name, from, to) => {
    const { row, syncModified } = setup(
      withFields(),
      withFields("index: false\n").replace(from, to),
    );

    await syncModified();

    expect(row.updatedAt).toEqual(commitDate);
  });

  it("저장된 원문이 없으면 커밋 시각을 쓴다", async () => {
    const { row, syncModified } = setup(body, body, { content: null });

    await syncModified();

    expect(row.updatedAt).toEqual(commitDate);
  });

  it.each([
    ["내용이 그대로인", withFields()],
    ["요약만 더한", withFields("description: 새 요약\n")],
  ])("%s 비활성 글을 되살려도 저장된 수정일을 지킨다", async (_name, after) => {
    const { row, service } = setup(withFields(), after, { isActive: false });

    await service.syncAll("head-sha");

    expect(row).toMatchObject({ isActive: true, updatedAt: storedDate });
  });

  it("비활성 글을 되살리면서 본문이 바뀌면 커밋 시각을 쓴다", async () => {
    const { row, service } = setup(withFields(), `${withFields()}\n덧붙임`, { isActive: false });

    await service.syncAll("head-sha");

    expect(row).toMatchObject({ isActive: true, updatedAt: commitDate });
  });

  it.each(["전체", "증분"])(
    "%s 동기화에서 경로의 대소문자만 바뀌고 요약을 더한 글은 이미지가 있어도 수정일을 지킨다",
    async (mode) => {
      const oldPath = "ai/intro.md";
      const { row, service } = setup(withFields(), withFields("description: 새 요약\n"), {
        path: oldPath,
      });

      await (mode === "전체"
        ? service.syncAll("head-sha")
        : service.syncChanged(
            [{ status: "renamed", filename: path, previous_filename: oldPath }],
            "head-sha",
          ));

      expect(row).toMatchObject({ path, isActive: true, updatedAt: storedDate });
      expect(row.content).toContain("/AI/images/a.png");
    },
  );

  it("글을 저장한 뒤 실패한 동기화를 다시 돌려도 지킨 수정일이 커밋 시각으로 돌아가지 않는다", async () => {
    const { row, postRepo, syncModified } = setup(
      withFields(),
      withFields("description: 새 요약\n"),
    );
    vi.spyOn(postRepo, "getAllWithContent").mockRejectedValueOnce(new Error("실패"));

    await expect(syncModified()).rejects.toThrow("실패");
    expect(row).toMatchObject({ sha: "new-sha", updatedAt: storedDate });

    await syncModified();
    expect(row.updatedAt).toEqual(storedDate);
  });
});

describe("PostSyncService 옮긴 글", () => {
  const oldPath = "java/tip.md";
  const newPath = "database/tip.md";
  const writtenAt = new Date("2026-03-01T00:00:00Z");
  const editedAt = new Date("2026-04-01T00:00:00Z");
  const movedAt = new Date("2026-12-01T00:00:00Z");
  const body = "# 요령\n\n본문이다.\n\n![그림](./images/a.png)\n";
  const sha = "sha-of-body";
  const MODES = ["증분", "전체"] as const;

  function makeRow(path: string, values: Partial<StoredPost> = {}): StoredPost {
    return {
      id: 1,
      path,
      slug: path,
      sha,
      isActive: true,
      content: rewriteImagePaths(body, path),
      createdAt: writtenAt,
      updatedAt: editedAt,
      ...values,
    };
  }

  /** files 는 GitHub 에 지금 있는 파일이다. 커밋 이력은 옮긴 날부터만 보인다. */
  function setup(rows: StoredPost[], files: Record<string, { content: string; sha: string }>) {
    const { githubApi } = makeMocks();
    vi.mocked(githubApi.getDirectoryContents).mockResolvedValue(
      Object.entries(files).map(([path, file]) => ({
        name: path.split("/").at(-1) ?? path,
        path,
        sha: file.sha,
        type: "file",
      })),
    );
    vi.mocked(githubApi.getFileContent).mockImplementation(async (path) => files[path] ?? null);
    vi.mocked(githubApi.getFileCommitDates).mockResolvedValue({
      createdAt: movedAt,
      updatedAt: movedAt,
    });
    const visits = new Map([[oldPath, 30]]);
    const postRepo = makeCaseInsensitivePostRepo(rows, visits);
    const service = new PostSyncService(postRepo, githubApi);
    const sync = (mode: (typeof MODES)[number], from = oldPath, to = newPath) =>
      mode === "전체"
        ? service.syncAll("head-sha")
        : service.syncChanged(
            [{ status: "renamed", filename: to, previous_filename: from }],
            "head-sha",
          );
    const find = (path: string) => rows.find((row) => row.path === path);
    return { postRepo, visits, service, sync, find };
  }

  it.each(MODES)("%s 동기화에서 그대로 옮긴 글은 작성일과 수정일, 조회수를 이어받는다", async (mode) => {
    const { visits, sync, find } = setup([makeRow(oldPath)], { [newPath]: { content: body, sha } });

    await sync(mode);

    expect(find(oldPath)?.isActive).toBe(false);
    expect(find(newPath)).toMatchObject({
      isActive: true,
      createdAt: writtenAt,
      updatedAt: editedAt,
    });
    expect(find(newPath)?.content).toContain("/database/images/a.png");
    expect([...visits]).toEqual([[newPath, 30]]);
  });

  it("옮기면서 본문도 고친 글은 작성일만 이어받고 수정일은 마지막 커밋 시각이다", async () => {
    const { sync, find } = setup([makeRow(oldPath)], {
      [newPath]: { content: `${body}\n덧붙인 글\n`, sha: "edited" },
    });

    await sync("증분");

    expect(find(newPath)).toMatchObject({ createdAt: writtenAt, updatedAt: movedAt });
  });

  it("옮기면서 앞표지의 요약만 더한 글은 수정일도 이어받는다", async () => {
    const { sync, find } = setup([makeRow(oldPath)], {
      [newPath]: { content: `---\ndescription: 새 요약\n---\n\n${body}`, sha: "described" },
    });

    await sync("증분");

    expect(find(newPath)).toMatchObject({ createdAt: writtenAt, updatedAt: editedAt });
  });

  it.each(
    MODES.flatMap((mode) =>
      (["글을 저장하기 전", "글을 저장한 뒤"] as const).map((when) => [mode, when] as const),
    ),
  )("%s 동기화가 %s 실패해 다시 돌려도 날짜를 이어받고 조회수를 두 번 더하지 않는다", async (mode, when) => {
    const { postRepo, visits, sync, find } = setup([makeRow(oldPath)], {
      [newPath]: { content: body, sha },
    });
    visits.set(newPath, 5);
    vi.spyOn(postRepo, when === "글을 저장하기 전" ? "create" : "getAllWithContent")
      .mockRejectedValueOnce(new Error("DB 연결 끊김"));

    await expect(sync(mode)).rejects.toThrow("DB 연결 끊김");
    await sync(mode);

    expect(find(oldPath)?.isActive).toBe(false);
    expect(find(newPath)).toMatchObject({
      isActive: true,
      createdAt: writtenAt,
      updatedAt: editedAt,
    });
    expect([...visits]).toEqual([[newPath, 35]]);
  });

  it("옮기면서 고친 글의 동기화를 다시 돌려도 수정일이 옛 값으로 돌아가지 않는다", async () => {
    const { postRepo, sync, find } = setup([makeRow(oldPath)], {
      [newPath]: { content: `${body}\n덧붙인 글\n`, sha: "edited" },
    });
    vi.spyOn(postRepo, "getAllWithContent").mockRejectedValueOnce(new Error("실패"));

    await expect(sync("증분")).rejects.toThrow("실패");
    await sync("증분");

    expect(find(newPath)).toMatchObject({ createdAt: writtenAt, updatedAt: movedAt });
  });

  it.each(MODES)("%s 동기화에서 옮겼다가 되돌린 글은 두 행 가운데 이른 작성일을 쓴다", async (mode) => {
    const rows = [
      makeRow(oldPath, { isActive: false, content: "# 옮기기 전 본문" }),
      makeRow(newPath, { id: 2, createdAt: movedAt }),
    ];
    const { sync, find } = setup(rows, { [oldPath]: { content: body, sha } });

    await sync(mode, newPath, oldPath);

    expect(rows).toHaveLength(2);
    expect(find(newPath)?.isActive).toBe(false);
    expect(find(oldPath)).toMatchObject({
      id: 1,
      isActive: true,
      createdAt: writtenAt,
      updatedAt: editedAt,
    });
  });

  it.each(MODES)("%s 동기화에서 경로의 대소문자만 바뀐 글은 조회수를 건드리지 않는다", async (mode) => {
    const casedPath = "Java/tip.md";
    const rows = [makeRow(oldPath)];
    const { postRepo, visits, sync } = setup(rows, { [casedPath]: { content: body, sha } });
    const move = vi.spyOn(postRepo, "movePost");

    await sync(mode, oldPath, casedPath);

    expect(rows).toMatchObject([
      { path: casedPath, isActive: true, createdAt: writtenAt, updatedAt: editedAt },
    ]);
    expect(move).not.toHaveBeenCalled();
    expect([...visits]).toEqual([[oldPath, 30]]);
  });

  it.each([
    [
      "사라진 글 둘의 내용이 같으면",
      [makeRow(oldPath), makeRow("java/copy.md", { id: 2 })],
      { [newPath]: { content: body, sha } },
    ],
    [
      "내용이 같은 새 파일이 둘이면",
      [makeRow(oldPath)],
      { [newPath]: { content: body, sha }, "database/copy.md": { content: body, sha } },
    ],
    [
      "예전에 옮긴 글과 내용이 같은 파일을 더하면",
      [makeRow(oldPath, { isActive: false }), makeRow("java/now.md", { id: 2 })],
      { "java/now.md": { content: body, sha }, [newPath]: { content: body, sha } },
    ],
  ])("전체 동기화에서 %s 옮긴 글로 보지 않는다", async (_name, rows, files) => {
    const { visits, sync, find } = setup(rows, files);

    await sync("전체");

    expect(find(newPath)).toMatchObject({ isActive: true, createdAt: movedAt });
    expect([...visits]).toEqual([[oldPath, 30]]);
  });

  // GitHub 는 두 경로가 모두 남아 있으면 이름 변경이 아니라 수정으로 알려 준다. 이름 변경으로 오더라도 글을 잃지 않는지 함께 본다.
  const otherBody = "# 다른 글\n\n다른 본문이다.\n";
  const other = { content: otherBody, sha: "sha-of-other" };
  const mine = { content: body, sha };
  const makePair = () => [
    makeRow(oldPath),
    makeRow(newPath, { id: 2, sha: other.sha, content: otherBody }),
  ];

  it.each([
    [
      "맞바꾼 두 글을 수정으로 받아도",
      { [oldPath]: other, [newPath]: mine },
      [
        { status: "modified", filename: oldPath },
        { status: "modified", filename: newPath },
      ],
    ],
    [
      "맞바꾼 두 글을 이름 변경으로 받아도",
      { [oldPath]: other, [newPath]: mine },
      [
        { status: "renamed", filename: newPath, previous_filename: oldPath },
        { status: "renamed", filename: oldPath, previous_filename: newPath },
      ],
    ],
    [
      "차례로 밀린 두 글을 삭제, 수정, 추가로 받아도",
      { [newPath]: mine, "kafka/tip.md": other },
      [
        { status: "removed", filename: oldPath },
        { status: "modified", filename: newPath },
        { status: "added", filename: "kafka/tip.md" },
      ],
    ],
    [
      "차례로 밀린 두 글을 이름 변경으로 받아도",
      { [newPath]: mine, "kafka/tip.md": other },
      [
        { status: "renamed", filename: newPath, previous_filename: oldPath },
        { status: "renamed", filename: "kafka/tip.md", previous_filename: newPath },
      ],
    ],
    ["맞바꾼 두 글을 전체 동기화해도", { [oldPath]: other, [newPath]: mine }, null],
    ["차례로 밀린 두 글을 전체 동기화해도", { [newPath]: mine, "kafka/tip.md": other }, null],
  ] satisfies Array<[string, Record<string, typeof mine>, ChangedFile[] | null]>)(
    "%s GitHub 에 있는 글만 제 본문으로 보이고 조회수의 합이 그대로다",
    async (_name, files, changes) => {
      const rows = makePair();
      const { visits, service } = setup(rows, files);
      visits.set(newPath, 5);

      await (changes ? service.syncChanged(changes, "head-sha") : service.syncAll("head-sha"));

      const shown = rows.filter(({ isActive }) => isActive).map((row) => [row.path, row.sha]);
      expect(Object.fromEntries(shown)).toEqual(
        Object.fromEntries(Object.entries(files).map(([path, file]) => [path, file.sha])),
      );
      expect([...visits.values()].reduce((sum, count) => sum + count, 0)).toBe(35);
    },
  );

  it("옮기지 않고 지운 글의 조회수는 옛 경로에 남긴다", async () => {
    const { visits, sync, find } = setup([makeRow(oldPath)], {});

    await sync("전체");

    expect(find(oldPath)?.isActive).toBe(false);
    expect([...visits]).toEqual([[oldPath, 30]]);
  });
});

describe("PostSyncService helpers", () => {
  it("parsePath는 category, folder, title을 분리한다", () => {
    expect(parsePath("AI/RAG/hello_world.mdx")).toEqual({
      category: "AI",
      foldersList: ["RAG"],
      subcategory: "RAG",
      title: "hello world",
    });
  });

  it("mergeCategories는 경로 category를 우선하고 중복과 공백을 제거한다", () => {
    expect(mergeCategories("AI", [" AI ", "", "DevOps"])).toEqual([
      "AI",
      "DevOps",
    ]);
  });

  it("resolveFrontMatterMeta는 tag와 series metadata를 정규화한다", () => {
    expect(
      resolveFrontMatterMeta(
        { tags: ["AI", " ai "], series: "RAG", seriesOrder: "2" },
        "AI/rag.md",
      ),
    ).toEqual({ tags: ["ai"], series: "RAG", seriesOrder: 2 });
  });

  it.each([
    ["순서가 저장할 수 있는 수보다 크면", "입문", "20261225001"],
    ["순서가 음수이면", "입문", -1],
    ["이름이 255자를 넘으면", "가".repeat(256), 1],
  ])("시리즈 %s 이름과 순서를 비우고 태그는 남긴다", (_name, series, seriesOrder) => {
    expect(
      resolveFrontMatterMeta({ tags: ["ai"], series, seriesOrder }, "AI/rag.md"),
    ).toEqual({ tags: ["ai"], series: null, seriesOrder: null });
    expect(loggerMock.warn).toHaveBeenCalledWith(
      expect.objectContaining({ path: "AI/rag.md" }),
      expect.stringContaining("series 메타 무시"),
    );
  });

  it("알려지지 않은 category key를 경고한다", () => {
    warnUnknownFrontMatterCategories(
      "AI/rag.md",
      "AI",
      ["unknown/path"],
      new Set(),
    );

    expect(loggerMock.warn).toHaveBeenCalledWith(
      { path: "AI/rag.md", categories: ["unknown/path"] },
      "frontmatter categories 에 알려지지 않은 category key 포함",
    );
  });
});
