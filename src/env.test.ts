import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("환경 변수의 GitHub 토큰 검사", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("SKIP_ENV_VALIDATION", "");
    vi.stubEnv("SYNC_API_KEY", "key");
    vi.stubEnv("GITHUB_TOKEN", "");
    vi.stubEnv("GITHUB_TOKEN_FILE", "");
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each(["GITHUB_TOKEN", "GITHUB_TOKEN_FILE"])("%s 하나만 있어도 시작한다", async (name) => {
    vi.stubEnv(name, "value");

    await expect(import("./env")).resolves.toBeDefined();
  });

  it("둘 다 없으면 시작할 때 실패한다", async () => {
    await expect(import("./env")).rejects.toThrow("Invalid environment variables");
  });
});
