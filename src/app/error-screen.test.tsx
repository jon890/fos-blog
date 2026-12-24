// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
// jsdom 에는 테마를 정할 때 읽는 matchMedia 가 없다
vi.mock("@/components/ThemeProvider", () => ({ ThemeProvider: ({ children }: { children: ReactNode }) => children }));

import BlogError from "./(blog)/error";
import RootError from "./error";
import GlobalError from "./global-error";
import NotFound from "./not-found";

afterEach(cleanup);

const screens = [
  ["공개 화면 안", BlogError],
  ["공개 레이아웃 밖", RootError],
] as const;

describe("조회 실패 화면", () => {
  it.each(screens)("%s: 잠시 뒤 다시 하라고 알리고 단추를 누르면 다시 받아 온다", async (_name, Screen) => {
    const retry = vi.fn();
    render(<Screen retry={retry} />);

    expect(screen.getByRole("alert").textContent).toContain("잠시 뒤 다시 시도해 주세요");
    await userEvent.setup().click(screen.getByRole("button", { name: "다시 시도" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it("없는 주소의 화면과 제목이 다르고 색인 여부를 적지 않는다", () => {
    const failure = renderToStaticMarkup(<RootError retry={vi.fn()} />);
    const missing = renderToStaticMarkup(<NotFound />);

    expect(missing).toContain("페이지를 찾을 수 없습니다");
    expect(failure).not.toContain("찾을 수 없습니다");
    expect(failure).not.toContain("robots");
  });

  it("루트 레이아웃까지 실패하면 html 과 한국어 표시를 직접 갖는다", () => {
    const dom = new DOMParser().parseFromString(renderToStaticMarkup(<GlobalError retry={vi.fn()} />), "text/html");
    expect(dom.documentElement.lang).toBe("ko");
    expect(dom.querySelector("h1")?.textContent).toBe("지금은 화면을 불러오지 못했습니다");
  });
});
