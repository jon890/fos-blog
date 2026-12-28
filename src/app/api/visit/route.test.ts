import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getPostId: vi.fn(),
  recordVisit: vi.fn(),
  logError: vi.fn(),
}));

vi.mock("@/infra/db/repositories", () => ({
  getRepositories: () => ({
    post: { getPostId: mocks.getPostId },
    visit: { recordVisit: mocks.recordVisit },
  }),
}));
vi.mock("@/lib/logger", () => ({
  default: { child: () => ({ error: mocks.logError, warn: vi.fn(), info: vi.fn() }) },
}));

import { MAX_REQUESTS_PER_WINDOW } from "@/middleware/rateLimit";
import { POST } from "./route";

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

/** 블로그 화면이 보내는 요청. 헤더 값을 null 로 주면 그 헤더를 뺀다. */
function visitRequest(body: unknown, headers: Record<string, string | null> = {}): NextRequest {
  const merged = {
    "content-type": "application/json",
    "sec-fetch-site": "same-origin",
    "x-real-ip": "203.0.113.1",
    ...headers,
  };
  return new NextRequest("http://localhost/api/visit", {
    method: "POST",
    headers: Object.entries(merged).filter((entry): entry is [string, string] => entry[1] !== null),
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("POST /api/visit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getPostId.mockResolvedValue(1);
    mocks.recordVisit.mockResolvedValue(true);
  });

  it("홈을 열면 글을 찾지 않고 홈의 방문을 기록한다", async () => {
    expect((await POST(visitRequest({ pathname: "/" }))).status).toBe(204);
    expect(mocks.getPostId).not.toHaveBeenCalled();
    expect(mocks.recordVisit).toHaveBeenCalledExactlyOnceWith("/", sha256("203.0.113.1"));
  });

  it("글을 열면 주소를 글의 경로로 바꾸어 기록한다", async () => {
    const pathname = `/posts/java/${encodeURIComponent("한글 100%.md")}`;
    expect((await POST(visitRequest({ pathname }))).status).toBe(204);
    expect(mocks.getPostId).toHaveBeenCalledWith("java/한글 100%.md");
    expect(mocks.recordVisit).toHaveBeenCalledExactlyOnceWith("java/한글 100%.md", sha256("203.0.113.1"));
  });

  it("글이 없는 경로는 기록하지 않는다", async () => {
    mocks.getPostId.mockResolvedValue(null);
    expect((await POST(visitRequest({ pathname: "/posts/none.md" }))).status).toBe(204);
    expect(mocks.recordVisit).not.toHaveBeenCalled();
  });

  it("주소가 300자이면 기록하고 301자이면 글을 찾지도 기록하지도 않는다", async () => {
    const address = (length: number) => `/posts/${"a".repeat(length - "/posts/".length)}`;

    await POST(visitRequest({ pathname: address(301) }));
    expect(mocks.getPostId).not.toHaveBeenCalled();
    expect(mocks.recordVisit).not.toHaveBeenCalled();

    await POST(visitRequest({ pathname: address(300) }));
    expect(mocks.recordVisit).toHaveBeenCalledOnce();
  });

  it.each(["/categories", "/about", "posts/a.md", "", "/posts/%E0%A4%A"])(
    "홈도 글도 아니거나 읽을 수 없는 주소 '%s' 는 오류 없이 기록하지 않는다",
    async (pathname) => {
      expect((await POST(visitRequest({ pathname }))).status).toBe(204);
      expect(mocks.recordVisit).not.toHaveBeenCalled();
      expect(mocks.logError).not.toHaveBeenCalled();
    },
  );

  it.each([
    ["JSON 이 아닌 본문", "{"],
    ["null 본문", null],
    ["주소가 문자열이 아닌 본문", { pathname: ["/"] }],
  ])("%s은 400 으로 거절하고 기록하지 않는다", async (_, body) => {
    expect((await POST(visitRequest(body))).status).toBe(400);
    expect(mocks.recordVisit).not.toHaveBeenCalled();
  });

  it.each([
    ["다른 사이트", { "sec-fetch-site": "cross-site" }],
    ["같은 도메인의 다른 하위 주소", { "sec-fetch-site": "same-site" }],
    [
      "Sec-Fetch-Site 가 없는 브라우저로 다른 사이트",
      { "sec-fetch-site": null, "content-type": "text/plain;charset=UTF-8" },
    ],
    ["본문 형식을 알리지 않은 다른 사이트", { "sec-fetch-site": null, "content-type": null }],
  ])("%s에서 온 요청은 403 으로 거절하고 기록하지 않는다", async (_, headers) => {
    expect((await POST(visitRequest({ pathname: "/" }, headers))).status).toBe(403);
    expect(mocks.recordVisit).not.toHaveBeenCalled();
  });

  it("Sec-Fetch-Site 를 보내지 않는 오래된 브라우저로 블로그를 열어도 기록한다", async () => {
    expect((await POST(visitRequest({ pathname: "/" }, { "sec-fetch-site": null }))).status).toBe(204);
    expect(mocks.recordVisit).toHaveBeenCalledOnce();
  });

  it("방문자가 꾸민 x-forwarded-for 대신 x-real-ip 로 방문자를 가린다", async () => {
    await POST(visitRequest({ pathname: "/" }, { "x-forwarded-for": "198.51.100.9" }));
    expect(mocks.recordVisit).toHaveBeenCalledWith("/", sha256("203.0.113.1"));
  });

  it("x-real-ip 가 없으면 x-forwarded-for 의 첫 주소로 방문자를 가린다", async () => {
    await POST(visitRequest({ pathname: "/" }, { "x-real-ip": null, "x-forwarded-for": "198.51.100.9, 10.0.0.1" }));
    expect(mocks.recordVisit).toHaveBeenCalledWith("/", sha256("198.51.100.9"));
  });

  it("한 IP 가 한도를 넘겨 부르면 429 로 거절하고 기록하지 않는다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const ip = { "x-real-ip": "203.0.113.77" };
      for (let i = 0; i < MAX_REQUESTS_PER_WINDOW; i++) await POST(visitRequest({ pathname: "/" }, ip));
      mocks.recordVisit.mockClear();

      const response = await POST(visitRequest({ pathname: "/" }, ip));
      expect(response.status).toBe(429);
      expect(response.headers.get("Retry-After")).toBeTruthy();
      expect(mocks.recordVisit).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("글 조회가 실패하면 기록하지 않고 원인을 로그에 남긴다", async () => {
    mocks.getPostId.mockRejectedValue(new Error("DB 연결 끊김"));
    expect((await POST(visitRequest({ pathname: "/posts/a.md" }))).status).toBe(500);
    expect(mocks.recordVisit).not.toHaveBeenCalled();
    expect(mocks.logError).toHaveBeenCalledWith(
      expect.objectContaining({
        component: "api.visit",
        operation: "recordVisit",
        pathname: "/posts/a.md",
        err: expect.any(Error),
      }),
      expect.any(String),
    );
  });
});
