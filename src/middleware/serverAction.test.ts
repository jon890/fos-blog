import { describe, expect, it } from "vitest";
import {
  isMalformedServerAction,
  rejectMalformedServerAction,
  REJECTED_HEADER,
} from "./serverAction";

const VALID_ID = "40" + "0123456789abcdef0123456789abcdef01234567";

function request(actionId: string | null, method = "POST"): Request {
  const headers = new Headers();
  if (actionId !== null) headers.set("Next-Action", actionId);
  return new Request("http://localhost/posts/a.md", { method, headers });
}

describe("rejectMalformedServerAction", () => {
  it("서버 액션 헤더 값이 x 인 POST 는 Next 와 같은 400 응답으로 거절하고 proxy 표시 헤더를 단다", async () => {
    const response = rejectMalformedServerAction(request("x"));
    expect(response).not.toBeNull();
    expect(response!.status).toBe(400);
    expect(await response!.text()).toBe("Invalid Server Action request.");
    expect(response!.headers.get(REJECTED_HEADER)).toBe("malformed-action-id");
  });

  it.each([
    ["빈 값", ""],
    ["한 글자", "x"],
    ["41자", VALID_ID.slice(1)],
    ["43자", VALID_ID + "0"],
    ["16진수가 아닌 42자", "g".repeat(42)],
    ["대문자 16진수", VALID_ID.toUpperCase().replace("40", "4A")],
  ])("모양이 틀린 서버 액션 ID(%s)는 거절 대상이다", (_label, id) => {
    expect(isMalformedServerAction(request(id))).toBe(true);
  });

  it("Next 가 만드는 42자 소문자 16진수 ID 는 정상 서버 액션으로 보고 통과시킨다", () => {
    expect(isMalformedServerAction(request(VALID_ID))).toBe(false);
    expect(rejectMalformedServerAction(request(VALID_ID))).toBeNull();
  });

  it("POST 가 아니거나 서버 액션 헤더가 없으면 Next 가 액션으로 처리하지 않으므로 건드리지 않는다", () => {
    expect(rejectMalformedServerAction(request("x", "GET"))).toBeNull();
    expect(rejectMalformedServerAction(request(null))).toBeNull();
  });
});
