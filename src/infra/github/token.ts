import { readFile } from "node:fs/promises";
import { env } from "@/env";
import logger from "@/lib/logger";

const log = logger.child({ module: "infra/github/token" });

type TokenSource = "file" | "env" | "none";
let lastSource: TokenSource | undefined;

async function readTokenFile(): Promise<string | undefined> {
  if (!env.GITHUB_TOKEN_FILE) return undefined;
  try {
    return (await readFile(env.GITHUB_TOKEN_FILE, "utf8")).trim() || undefined;
  } catch {
    return undefined;
  }
}

function resolveSource(fileToken: string | undefined): TokenSource {
  if (fileToken) return "file";
  return env.GITHUB_TOKEN ? "env" : "none";
}

/**
 * GitHub 를 부를 때 쓸 토큰을 돌려준다.
 * 파일은 만료되기 전에 바깥에서 새 토큰으로 바꿔 두므로 값을 기억하지 않고 부를 때마다 읽는다.
 * 파일을 읽지 못하거나 비었으면 GITHUB_TOKEN 을 쓴다.
 */
export async function readGitHubToken(): Promise<string | undefined> {
  const fileToken = await readTokenFile();
  const source = resolveSource(fileToken);
  if (source !== lastSource) {
    lastSource = source;
    const expected: TokenSource = env.GITHUB_TOKEN_FILE ? "file" : "env";
    log[source === expected ? "info" : "warn"]({ operation: "github-token", source }, "github token source selected");
  }
  return fileToken ?? env.GITHUB_TOKEN;
}
