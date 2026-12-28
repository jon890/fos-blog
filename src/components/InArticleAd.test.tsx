// @vitest-environment jsdom

import { StrictMode } from "react";
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InArticleAd } from "./InArticleAd";

const CLIENT_ID = "ca-pub-fixture";

/** 광고 스크립트를 받은 상태. 스크립트는 배열을 push 만 있는 객체로 바꾼다. */
function loadAdScript(push = vi.fn()) {
  window.adsbygoogle = { push };
  return push;
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete window.adsbygoogle;
});

describe("InArticleAd 의 광고 요청", () => {
  it("자리를 한 번 요청하고 다시 그려도 또 요청하지 않는다", () => {
    const push = loadAdScript();
    const { rerender } = render(<InArticleAd key="a.md" clientId={CLIENT_ID} />);
    rerender(<InArticleAd key="a.md" clientId={CLIENT_ID} />);

    expect(push).toHaveBeenCalledExactlyOnceWith({});
  });

  it("다른 글로 옮기면 새 자리를 만들어 한 번 더 요청한다", () => {
    const push = loadAdScript();
    const { container, rerender } = render(<InArticleAd key="a.md" clientId={CLIENT_ID} />);
    const first = container.querySelector("ins");
    rerender(<InArticleAd key="b.md" clientId={CLIENT_ID} />);

    expect(container.querySelector("ins")).not.toBe(first);
    expect(push).toHaveBeenCalledTimes(2);
  });

  it("개발 모드가 effect 를 두 번 실행해도 한 번만 요청한다", () => {
    const push = loadAdScript();
    render(<InArticleAd clientId={CLIENT_ID} />, { wrapper: StrictMode });

    expect(push).toHaveBeenCalledOnce();
  });

  it("스크립트를 받기 전에 개발 모드가 effect 를 두 번 실행해도 요청이 하나만 쌓인다", () => {
    render(<InArticleAd clientId={CLIENT_ID} />, { wrapper: StrictMode });

    expect(window.adsbygoogle).toEqual([{}]);
  });

  it("스크립트를 받기 전에 다른 글로 옮기면 떠난 글의 요청을 거둔다", () => {
    const { rerender, unmount } = render(<InArticleAd key="a.md" clientId={CLIENT_ID} />);
    rerender(<InArticleAd key="b.md" clientId={CLIENT_ID} />);
    expect(window.adsbygoogle).toEqual([{}]);

    unmount();
    expect(window.adsbygoogle).toEqual([]);
  });

  it("광고 스크립트가 오류를 던져도 글 화면은 그대로 남는다", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    loadAdScript(
      vi.fn(() => {
        throw new Error("No slot size");
      }),
    );
    const { container } = render(<InArticleAd clientId={CLIENT_ID} />);

    expect(container.querySelector("ins")).not.toBeNull();
    expect(consoleError).toHaveBeenCalledOnce();
  });
});
