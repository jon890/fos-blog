import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getCommit: vi.fn(),
  getTree: vi.fn(),
  getContent: vi.fn(),
  listCommits: vi.fn(),
  compareCommitsWithBasehead: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("./client", () => ({
  octokit: {
    git: {
      getCommit: mocks.getCommit,
      getTree: mocks.getTree,
    },
    repos: {
      getContent: mocks.getContent,
      listCommits: mocks.listCommits,
      compareCommitsWithBasehead: mocks.compareCommitsWithBasehead,
    },
  },
  OWNER: "owner",
  REPO: "repo",
  BRANCH: "main",
}));

vi.mock("@/lib/logger", () => ({
  default: {
    child: () => ({ warn: mocks.warn, info: vi.fn(), error: vi.fn() }),
  },
}));

import { PostSyncService } from "@/services/PostSyncService";
import * as githubApi from "./api";
import {
  getChangedFilesSince,
  getDirectoryContents,
  getFileContent,
  getRepositoryFolderPaths,
} from "./api";

function httpError(status: number): Error & { status: number } {
  return Object.assign(new Error(`HTTP ${status}`), { status });
}

describe("getRepositoryFolderPaths", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCommit.mockResolvedValue({ data: { tree: { sha: "root-sha" } } });
  });

  it("recursive tree에서 최상위와 하위 폴더 경로를 수집한다", async () => {
    mocks.getTree.mockResolvedValue({
      data: {
        truncated: false,
        tree: [
          { path: "AI", type: "tree", sha: "ai-sha" },
          { path: "AI/RAG", type: "tree", sha: "rag-sha" },
          { path: "AI/RAG/intro.md", type: "blob", sha: "file-sha" },
        ],
      },
    });

    const result = await getRepositoryFolderPaths("head-sha");

    expect(result).toEqual(new Set(["AI", "AI/RAG"]));
    expect(mocks.getTree).toHaveBeenCalledWith({
      owner: "owner",
      repo: "repo",
      tree_sha: "root-sha",
      recursive: "1",
    });
  });

  it("빈 repository tree는 빈 Set을 반환한다", async () => {
    mocks.getTree.mockResolvedValue({
      data: { truncated: false, tree: [] },
    });

    await expect(getRepositoryFolderPaths("head-sha")).resolves.toEqual(
      new Set(),
    );
  });

  it("recursive tree가 잘리면 하위 tree를 비재귀 순회해 경로를 완성한다", async () => {
    mocks.getTree
      .mockResolvedValueOnce({ data: { truncated: true, tree: [] } })
      .mockResolvedValueOnce({
        data: {
          truncated: false,
          tree: [{ path: "AI", type: "tree", sha: "ai-sha" }],
        },
      })
      .mockResolvedValueOnce({
        data: {
          truncated: false,
          tree: [{ path: "RAG", type: "tree", sha: "rag-sha" }],
        },
      })
      .mockResolvedValueOnce({ data: { truncated: false, tree: [] } });

    const result = await getRepositoryFolderPaths("head-sha");

    expect(result).toEqual(new Set(["AI", "AI/RAG"]));
    expect(mocks.getTree).toHaveBeenCalledTimes(4);
  });

  it("비재귀 tree도 잘리면 불완전 상태를 한 번 경고하고 null을 반환한다", async () => {
    mocks.getTree
      .mockResolvedValueOnce({ data: { truncated: true, tree: [] } })
      .mockResolvedValueOnce({ data: { truncated: true, tree: [] } });

    await expect(getRepositoryFolderPaths("head-sha")).resolves.toBeNull();
    expect(mocks.warn).toHaveBeenCalledOnce();
  });

  it("필수 tree 정보가 없으면 null을 반환한다", async () => {
    mocks.getTree
      .mockResolvedValueOnce({ data: { truncated: true, tree: [] } })
      .mockResolvedValueOnce({
        data: {
          truncated: false,
          tree: [{ path: "AI", type: "tree", sha: null }],
        },
      });

    await expect(getRepositoryFolderPaths("head-sha")).resolves.toBeNull();
    expect(mocks.warn).toHaveBeenCalledOnce();
  });

  it("GitHub API 오류는 한 번 경고하고 null을 반환한다", async () => {
    mocks.getCommit.mockRejectedValue(new Error("GitHub 오류"));

    await expect(getRepositoryFolderPaths("head-sha")).resolves.toBeNull();
    expect(mocks.warn).toHaveBeenCalledOnce();
  });
});

describe("GitHub 조회 실패 전파", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("파일이 없으면(404) null을 반환한다", async () => {
    mocks.getContent.mockRejectedValue(httpError(404));

    await expect(getFileContent("AI/gone.md")).resolves.toBeNull();
  });

  it("파일 조회가 404가 아닌 오류로 실패하면 파일 없음으로 바꾸지 않고 던진다", async () => {
    mocks.getContent.mockRejectedValue(httpError(403));

    await expect(getFileContent("AI/intro.md")).rejects.toThrow("HTTP 403");
  });

  it("폴더 조회가 실패하면 빈 폴더로 바꾸지 않고 던진다", async () => {
    mocks.getContent.mockRejectedValue(httpError(403));

    await expect(getDirectoryContents("AI")).rejects.toThrow("HTTP 403");
  });

  it("전체 동기화 중 폴더 하나의 조회가 실패해도 그 폴더의 글을 비활성화하지 않는다", async () => {
    mocks.getCommit.mockResolvedValue({ data: { tree: { sha: "root-sha" } } });
    mocks.getTree.mockResolvedValue({ data: { truncated: false, tree: [] } });
    mocks.getContent.mockImplementation(async ({ path }: { path: string }) => {
      if (path === "") {
        return { data: [{ name: "AI", path: "AI", sha: "dir", type: "dir" }] };
      }
      throw httpError(403);
    });
    const postRepo: ConstructorParameters<typeof PostSyncService>[0] = {
      create: vi.fn(),
      deactive: vi.fn(),
      deactivateByIds: vi.fn().mockResolvedValue(1),
      getAllForSync: vi
        .fn()
        .mockResolvedValue([
          { id: 1, path: "AI/intro.md", sha: "sha", isActive: true },
        ]),
      getAllWithContent: vi.fn().mockResolvedValue([]),
      getPostId: vi.fn(),
      getSyncState: vi.fn(),
      moveVisitsAndComments: vi.fn(),
      update: vi.fn(),
    };

    await expect(
      new PostSyncService(postRepo, githubApi).syncAll("head-sha"),
    ).rejects.toThrow("HTTP 403");
    expect(postRepo.deactivateByIds).not.toHaveBeenCalled();
  });
});

describe("getChangedFilesSince", () => {
  const files = [{ filename: "AI/intro.md", status: "modified" }];

  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("HEAD가 마지막 동기화 커밋의 뒤를 잇는 이력이면 변경 파일을 반환한다", async () => {
    mocks.compareCommitsWithBasehead.mockResolvedValue({
      data: { status: "ahead", files },
    });

    await expect(getChangedFilesSince("base", "head")).resolves.toEqual([
      {
        filename: "AI/intro.md",
        status: "modified",
        previous_filename: undefined,
      },
    ]);
  });

  it.each(["diverged", "behind"])(
    "강제 push로 마지막 동기화 커밋이 이력에서 빠지면(%s) 전체 동기화로 넘긴다",
    async (status) => {
      mocks.compareCommitsWithBasehead.mockResolvedValue({
        data: { status, files: status === "behind" ? [] : files },
      });

      await expect(getChangedFilesSince("base", "head")).resolves.toBeNull();
    },
  );
});
