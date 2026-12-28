import { Octokit } from "@octokit/rest";
import { env } from "@/env";
import { readGitHubToken } from "./token";

export const octokit = new Octokit();

// auth 옵션은 만들 때의 토큰을 계속 쓰므로, 요청마다 지금 토큰을 넣는다.
octokit.hook.before("request", async (options) => {
  const token = await readGitHubToken();
  if (token) options.headers.authorization = `Bearer ${token}`;
});

export const OWNER = env.GITHUB_OWNER;
export const REPO = env.GITHUB_REPO;
export const BRANCH = env.GITHUB_BRANCH;
