import { getRedirectStatusCodeFromError, getURLFromRedirectError } from "next/dist/client/components/redirect";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { describe, expect, it } from "vitest";
import { GET as defaultImage } from "@/app/og-default.png/route";
import { GET as thumbnail } from "./thumbnails/[category]/route";

/** 라우트가 던진 이동의 주소와 상태 코드. Next 가 이 오류를 응답으로 바꾼다. */
async function redirectOf(respond: () => unknown) {
  const error: unknown = await Promise.resolve()
    .then(respond)
    .catch((thrown: unknown) => thrown);
  if (!isRedirectError(error)) throw new Error("다른 주소로 보내지 않았다");
  return { url: getURLFromRedirectError(error), status: getRedirectStatusCodeFromError(error) };
}

const thumbnailOf = (category: string) =>
  redirectOf(() => thumbnail(new Request("http://localhost/"), { params: Promise.resolve({ category }) }));

describe("개편 전에 공개한 그림 주소", () => {
  it("기본 공유 이미지의 옛 주소를 부르면 새 공유 이미지로 영구 이동한다", async () => {
    expect(await redirectOf(defaultImage)).toEqual({ url: "/opengraph-image", status: 308 });
  });

  it.each([
    ["AI", "/api/og/category/AI"],
    ["AI%2FRAG", "/api/og/category/AI/RAG"],
    ["%ED%95%9C%EA%B8%80", "/api/og/category/%ED%95%9C%EA%B8%80"],
    ["%", "/api/og/category/%25"],
  ])("옛 대체 그림 %s 을 부르면 그 폴더의 공유 이미지로 영구 이동한다", async (category, url) => {
    expect(await thumbnailOf(category)).toEqual({ url, status: 308 });
  });
});
