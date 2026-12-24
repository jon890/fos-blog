import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PostSyncOptions } from "@/services";

const mocks = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  sync: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/sync-github", () => ({ syncGitHubToDatabase: mocks.sync }));
vi.mock("@/env", () => ({ env: { SYNC_API_KEY: "test-key" } }));
vi.mock("@/lib/logger", () => ({
  default: { child: vi.fn().mockReturnValue({ error: vi.fn() }) },
}));

import { POST } from "./route";

const request = (key = "test-key") =>
  new Request("https://example.com/api/sync", {
    method: "POST",
    headers: { authorization: `Bearer ${key}` },
  });

describe("동기화 API의 캐시 무효화", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("글이 추가, 수정되거나 내려가면 모든 페이지의 캐시를 비운다", async () => {
    mocks.sync.mockImplementation(async (options?: PostSyncOptions) => {
      options?.onPostsChanged?.();
      return { deleted: 1 };
    });

    const response = await POST(request());

    expect(response.status).toBe(200);
    expect(mocks.revalidatePath).toHaveBeenCalledExactlyOnceWith("/", "layout");
  });

  it("글을 바꾼 뒤 동기화가 실패해도 캐시를 비운다", async () => {
    mocks.sync.mockImplementation(async (options?: PostSyncOptions) => {
      options?.onPostsChanged?.();
      throw new Error("GitHub 조회 실패");
    });

    const response = await POST(request());

    expect(response.status).toBe(500);
    expect(mocks.revalidatePath).toHaveBeenCalledExactlyOnceWith("/", "layout");
  });

  // DB 장애 중에 캐시를 비우면 캐시로 버티던 살아 있는 글까지 500 이 된다.
  it("글을 바꾸지 못하고 실패하면 캐시를 그대로 둔다", async () => {
    mocks.sync.mockRejectedValue(new Error("db down"));

    const response = await POST(request());

    expect(response.status).toBe(500);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("바뀐 글이 없으면 캐시를 그대로 둔다", async () => {
    mocks.sync.mockResolvedValue({ deleted: 0 });

    await POST(request());

    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("인증이 틀리면 동기화도 캐시 무효화도 하지 않는다", async () => {
    const response = await POST(request("wrong"));

    expect(response.status).toBe(401);
    expect(mocks.sync).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });
});
