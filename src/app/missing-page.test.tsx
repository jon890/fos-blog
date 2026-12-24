import { renderToReadableStream } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { MissingPage } from "./missing-page";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn() }),
}));

describe("글이나 폴더가 없을 때의 화면", () => {
  it("자바스크립트를 꺼도 읽을 수 있게 안내와 링크를 HTML 에 담고, 404 를 알린다", async () => {
    const digests: unknown[] = [];
    const stream = await renderToReadableStream(<MissingPage />, {
      onError: (error) => {
        digests.push((error as { digest?: string }).digest);
      },
    });
    await stream.allReady;
    const html = await new Response(stream).text();

    expect(html).toContain("페이지를 찾을 수 없습니다");
    expect(html).toContain('href="/posts/latest"');
    expect(digests).toEqual(["NEXT_HTTP_ERROR_FALLBACK;404"]);
  });
});
