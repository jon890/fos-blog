import { octokit, OWNER, REPO, BRANCH } from "./client";
import logger from "@/lib/logger";

const log = logger.child({ module: "infra/github/api" });

function isRetryable(error: unknown): boolean {
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status: number }).status;
    return status === 429 || status >= 500;
  }
  return false;
}

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === maxAttempts || !isRetryable(err)) throw err;
      const delay = Math.pow(2, attempt) * 1000;
      log.warn({ attempt, maxAttempts, delay }, `GitHub API 재시도 (${attempt}/${maxAttempts})...`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw new Error("unreachable");
}

const VALID_STATUSES = new Set<string>([
  "added",
  "modified",
  "removed",
  "renamed",
  "copied",
  "changed",
  "unchanged",
]);

export interface ChangedFile {
  filename: string;
  status:
    | "added"
    | "modified"
    | "removed"
    | "renamed"
    | "copied"
    | "changed"
    | "unchanged";
  previous_filename?: string;
}

export async function getCurrentHeadSha(): Promise<string> {
  const response = await withRetry(() =>
    octokit.repos.getBranch({ owner: OWNER, repo: REPO, branch: BRANCH }),
  );
  return response.data.commit.sha;
}

export async function getRepositoryFolderPaths(
  commitSha: string,
): Promise<ReadonlySet<string> | null> {
  try {
    const commit = await withRetry(() =>
      octokit.git.getCommit({ owner: OWNER, repo: REPO, commit_sha: commitSha }),
    );
    const rootTreeSha = commit.data.tree.sha;
    if (!rootTreeSha) {
      log.warn({ commitSha }, "GitHub tree SHA 누락 -> category 검증 생략");
      return null;
    }

    const recursiveTree = await withRetry(() =>
      octokit.git.getTree({
        owner: OWNER,
        repo: REPO,
        tree_sha: rootTreeSha,
        recursive: "1",
      }),
    );

    if (!recursiveTree.data.truncated) {
      const folderPaths = new Set<string>();
      for (const item of recursiveTree.data.tree) {
        if (item.type !== "tree") continue;
        if (!item.path) {
          log.warn({ commitSha }, "GitHub tree 경로 누락 -> category 검증 생략");
          return null;
        }
        folderPaths.add(item.path);
      }
      return folderPaths;
    }

    const folderPaths = new Set<string>();
    const pendingTreeStack = [{ sha: rootTreeSha, path: "" }];

    while (pendingTreeStack.length > 0) {
      const current = pendingTreeStack.pop();
      if (!current) break;

      const tree = await withRetry(() =>
        octokit.git.getTree({
          owner: OWNER,
          repo: REPO,
          tree_sha: current.sha,
        }),
      );
      if (tree.data.truncated) {
        log.warn({ commitSha }, "GitHub tree 응답 잘림 -> category 검증 생략");
        return null;
      }

      for (const item of tree.data.tree) {
        if (item.type !== "tree") continue;
        if (!item.path || !item.sha) {
          log.warn({ commitSha }, "GitHub tree 정보 누락 -> category 검증 생략");
          return null;
        }

        const path = current.path ? `${current.path}/${item.path}` : item.path;
        folderPaths.add(path);
        pendingTreeStack.push({ sha: item.sha, path });
      }
    }

    return folderPaths;
  } catch (error) {
    log.warn(
      {
        err: error instanceof Error ? error : new Error(String(error)),
        commitSha,
      },
      "GitHub repository 폴더 조회 실패 -> category 검증 생략",
    );
    return null;
  }
}

/**
 * baseSha..headSha 사이의 변경 파일 목록 반환.
 * 변경 파일이 300개 이상이거나 baseSha 가 headSha 의 이력에 없으면 null을 반환 → full sync 폴백.
 */
export async function getChangedFilesSince(
  baseSha: string,
  headSha: string,
): Promise<ChangedFile[] | null> {
  try {
    const response = await withRetry(() =>
      octokit.repos.compareCommitsWithBasehead({
        owner: OWNER,
        repo: REPO,
        basehead: `${baseSha}...${headSha}`,
      }),
    );

    // compare 는 공통 조상부터 비교한다. 강제 push 로 baseSha 가 이력에서 빠지면
    // 그 커밋이 추가했던 파일의 삭제가 목록에 나오지 않는다.
    if (!["ahead", "identical"].includes(response.data.status)) {
      log.info(
        { status: response.data.status },
        "마지막 sync 커밋이 HEAD 이력에 없음 → full sync 폴백",
      );
      return null;
    }

    if (!response.data.files || response.data.files.length >= 300) {
      log.info("변경 파일이 300개 이상이거나 없음 → full sync 폴백");
      return null;
    }

    return response.data.files
      .filter((f) => VALID_STATUSES.has(f.status))
      .map((f) => ({
        filename: f.filename,
        status: f.status as ChangedFile["status"],
        previous_filename: f.previous_filename,
      }));
  } catch (error) {
    log.error(
      { err: error instanceof Error ? error : new Error(String(error)) },
      "Compare API 오류 → full sync 폴백",
    );
    return null;
  }
}

/**
 * GitHub 커밋 히스토리에서 파일의 최초 작성일(createdAt)과 최신 수정일(updatedAt)을 가져옴
 * per_page=100으로 최대 100개 커밋 조회 (배열 앞 = 최신, 뒤 = 오래된 순)
 */
export async function getFileCommitDates(
  filePath: string,
): Promise<{ createdAt: Date; updatedAt: Date } | null> {
  try {
    const response = await withRetry(() =>
      octokit.repos.listCommits({
        owner: OWNER,
        repo: REPO,
        path: filePath,
        per_page: 100,
      }),
    );

    const commits = response.data;
    if (commits.length === 0) return null;

    const latestCommit = commits[0];
    const firstCommit = commits[commits.length - 1];

    const updatedAt = new Date(
      latestCommit.commit.committer?.date ??
        latestCommit.commit.author?.date ??
        new Date(),
    );
    const createdAt = new Date(
      firstCommit.commit.committer?.date ??
        firstCommit.commit.author?.date ??
        updatedAt,
    );

    return { createdAt, updatedAt };
  } catch (error) {
    log.error(
      {
        err: error instanceof Error ? error : new Error(String(error)),
        filePath,
      },
      "커밋 날짜 조회 실패",
    );
    return null;
  }
}

/**
 * 파일 내용을 반환한다. 파일이 없을 때만 null 이다.
 * 그 밖의 조회 실패는 던진다. null 로 바꾸면 동기화가 "없는 파일" 로 보고 성공으로 끝난다.
 */
export async function getFileContent(
  path: string,
): Promise<{ content: string; sha: string } | null> {
  try {
    const response = await withRetry(() =>
      octokit.repos.getContent({ owner: OWNER, repo: REPO, path }),
    );
    if (!Array.isArray(response.data) && response.data.type === "file") {
      const content = Buffer.from(response.data.content, "base64").toString(
        "utf-8",
      );
      return { content, sha: response.data.sha };
    }
    return null;
  } catch (error: unknown) {
    if (
      error &&
      typeof error === "object" &&
      "status" in error &&
      error.status === 404
    ) {
      return null;
    }
    log.error(
      { err: error instanceof Error ? error : new Error(String(error)), path },
      "파일 내용 가져오기 실패",
    );
    throw error;
  }
}

/**
 * 디렉터리 항목을 반환한다. 조회 실패는 던진다.
 * 빈 목록으로 바꾸면 전체 동기화가 그 폴더의 글을 모두 삭제된 것으로 본다.
 */
export async function getDirectoryContents(path: string = "") {
  try {
    const response = await withRetry(() =>
      octokit.repos.getContent({ owner: OWNER, repo: REPO, path }),
    );
    if (Array.isArray(response.data)) return response.data;
    return [];
  } catch (error) {
    log.error(
      { err: error instanceof Error ? error : new Error(String(error)), path },
      "디렉토리 내용 가져오기 실패",
    );
    throw error;
  }
}
