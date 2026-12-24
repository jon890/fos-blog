// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VisitorCount } from "./VisitorCount";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("VisitorCount", () => {
  it("API 가 합계를 문자열로 보내도 천 단위로 끊어 표시한다", async () => {
    // MySQL 의 SUM 은 DECIMAL 이라 드라이버가 문자열로 돌려준다.
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ totalCount: "24220", todayCount: 1234 }),
      }),
    );

    render(<VisitorCount />);

    expect(await screen.findByText("24,220")).toBeTruthy();
    expect(screen.getByText("1,234")).toBeTruthy();
  });
});
