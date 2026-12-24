import { beforeEach, describe, expect, it, vi } from "vitest";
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

function makeMocks() {
  const postRepo: ConstructorParameters<typeof PostSyncService>[0] = {
    create: vi.fn().mockResolvedValue(undefined),
    deactive: vi.fn().mockResolvedValue(false),
    deactivateByIds: vi.fn().mockResolvedValue(0),
    getAllForSync: vi.fn().mockResolvedValue([]),
    getAllWithContent: vi.fn().mockResolvedValue([]),
    getSyncState: vi.fn().mockResolvedValue(null),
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
    ["기존 글을 수정하면", { id: 7, path: "AI/new.md", sha: "old-sha", isActive: true }],
    ["내려간 글을 되살리면", { id: 7, path: "AI/new.md", sha: "sha", isActive: false }],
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
};

/** 운영 DB처럼 경로의 대소문자를 구분하지 않는 저장소. */
function makeCaseInsensitivePostRepo(rows: StoredPost[]) {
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
    getSyncState: async (path) => {
      const row = find(path);
      return row ? { ...row } : null;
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
