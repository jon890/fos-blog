import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, type NextFetchEvent } from "next/server";

const mockTrackVisit = vi.hoisted(() => vi.fn());
const mockRateLimit = vi.hoisted(() => vi.fn());

vi.mock("@/middleware/visit", () => ({ trackVisit: mockTrackVisit }));
vi.mock("@/middleware/rateLimit", () => ({ rateLimit: mockRateLimit }));

import { proxy } from "./proxy";
import { REJECTED_HEADER } from "@/middleware/serverAction";

const VALID_ID = "40" + "0123456789abcdef0123456789abcdef01234567";
const event = {} as NextFetchEvent;

function request(actionId: string | null, method = "POST"): NextRequest {
  const headers = new Headers();
  if (actionId !== null) headers.set("Next-Action", actionId);
  return new NextRequest("http://localhost/posts/a.md", { method, headers });
}

describe("proxy 의 서버 액션 거절", () => {
  beforeEach(() => {
    mockTrackVisit.mockReset();
    mockRateLimit.mockReset().mockReturnValue(null);
  });

  it("모양이 틀린 서버 액션 헤더는 400 으로 돌려보내고 방문 기록을 남기지 않는다", () => {
    const response = proxy(request("x"), event);
    expect(response.status).toBe(400);
    expect(response.headers.get(REJECTED_HEADER)).toBe("malformed-action-id");
    expect(mockTrackVisit).not.toHaveBeenCalled();
  });

  it("맞는 모양의 서버 액션 헤더는 그대로 Next 로 넘기고 방문 기록도 기존대로 남긴다", () => {
    const response = proxy(request(VALID_ID), event);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(mockTrackVisit).toHaveBeenCalledTimes(1);
  });

  it("서버 액션 헤더가 없는 요청은 기존처럼 Next 로 넘기고 방문 기록을 남긴다", () => {
    const response = proxy(request(null, "GET"), event);
    expect(response.headers.get("x-middleware-next")).toBe("1");
    expect(mockTrackVisit).toHaveBeenCalledTimes(1);
  });

  it("rate limit 이 먼저 걸리면 서버 액션 헤더와 상관없이 rate limit 응답을 그대로 돌려준다", () => {
    const limited = new Response(null, { status: 429 });
    mockRateLimit.mockReturnValue(limited);
    expect(proxy(request("x"), event)).toBe(limited);
    expect(mockTrackVisit).not.toHaveBeenCalled();
  });
});
