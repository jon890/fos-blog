import { mkdtemp, rename, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  env: {} as { GITHUB_TOKEN?: string; GITHUB_TOKEN_FILE?: string },
  info: vi.fn(),
  warn: vi.fn(),
}));

vi.mock("@/env", () => ({ env: mocks.env }));
vi.mock("@/lib/logger", () => ({ default: { child: () => ({ info: mocks.info, warn: mocks.warn }) } }));

let directory: string;
let file: string;

/** GitHub 로 나가는 요청을 가로채 Authorization 헤더만 모은다. */
async function sentAuthorizations(calls: number, between?: () => Promise<void>) {
  const fetcher = vi.fn<typeof fetch>().mockImplementation(async () => Response.json({ name: "main" }));
  vi.stubGlobal("fetch", fetcher);
  const { octokit } = await import("./client");
  for (let call = 0; call < calls; call++) {
    if (call > 0) await between?.();
    await octokit.repos.getBranch({ owner: "owner", repo: "repo", branch: "main" });
  }
  return fetcher.mock.calls.map(([, init]) => new Headers(init?.headers).get("authorization"));
}

describe("GitHub 토큰 선택", () => {
  beforeEach(async () => {
    vi.resetModules();
    vi.clearAllMocks();
    directory = await mkdtemp(join(tmpdir(), "github-token-"));
    file = join(directory, "token");
    mocks.env.GITHUB_TOKEN = "env-token";
    mocks.env.GITHUB_TOKEN_FILE = file;
  });

  afterEach(async () => {
    vi.unstubAllGlobals();
    await rm(directory, { recursive: true });
  });

  it("실행 중에 토큰 파일이 바뀌면 다시 띄우지 않아도 다음 요청부터 새 토큰을 보낸다", async () => {
    await writeFile(file, "first\n");

    const sent = await sentAuthorizations(2, async () => {
      await writeFile(`${file}.new`, "second\n");
      await rename(`${file}.new`, file);
    });

    expect(sent).toEqual(["Bearer first", "Bearer second"]);
  });

  it.each([
    ["없으면", undefined],
    ["비었으면", "\n"],
  ])("토큰 파일이 %s GITHUB_TOKEN 을 보내고 경고를 한 번만 남긴다", async (_, content) => {
    if (content !== undefined) await writeFile(file, content);

    expect(await sentAuthorizations(2)).toEqual(["Bearer env-token", "Bearer env-token"]);
    expect(mocks.warn).toHaveBeenCalledOnce();
  });

  it("파일 경로를 주지 않으면 GITHUB_TOKEN 을 경고 없이 쓴다", async () => {
    mocks.env.GITHUB_TOKEN_FILE = undefined;

    expect(await sentAuthorizations(1)).toEqual(["Bearer env-token"]);
    expect(mocks.warn).not.toHaveBeenCalled();
  });

  it("쓸 토큰이 하나도 없으면 인증 헤더 없이 보낸다", async () => {
    mocks.env.GITHUB_TOKEN = undefined;

    expect(await sentAuthorizations(1)).toEqual([null]);
  });

  it("고른 토큰의 값을 로그에 남기지 않는다", async () => {
    await writeFile(file, "secret-value");

    await sentAuthorizations(1);

    expect(mocks.info).toHaveBeenCalledOnce();
    expect(JSON.stringify(mocks.info.mock.calls)).not.toContain("secret-value");
  });
});
