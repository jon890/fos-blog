// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

const fixture = vi.hoisted(() => ({
  env: {
    NEXT_PUBLIC_SITE_URL: "https://example.test",
    NEXT_PUBLIC_GOOGLE_ADSENSE_ID: "ca-pub-layout-fixture" as string | undefined,
    NEXT_PUBLIC_NAVER_SITE_VERIFICATION: undefined as string | undefined,
  },
}));

vi.mock("@/env", () => fixture);
vi.mock("server-only", () => ({}));
vi.mock("@/infra/db/repositories", () => ({ getRepositories: vi.fn() }));
vi.mock("sonner", () => ({ Toaster: () => <div data-testid="toaster" /> }));
vi.mock("@/components/ThemeProvider", () => ({
  ThemeProvider: ({ children }: { children: ReactNode }) => <div data-testid="theme">{children}</div>,
}));
vi.mock("@/components/Header", () => ({ Header: () => <header>공개 탐색</header> }));
vi.mock("@/components/SiteFooter", () => ({ SiteFooter: () => <footer>공개 안내</footer> }));
vi.mock("next/script", () => ({
  default: ({ src }: { src: string }) => <script src={src} />,
}));

import RootLayout, { metadata as rootMetadata } from "./layout";
import BlogLayout, { metadata as blogMetadata } from "./(blog)/layout";
import { metadata as notFoundMetadata } from "./not-found";
import { PRELOAD_FONTS } from "./fonts/preload";
import { SITE } from "@/lib/site";
import { getRepositories } from "@/infra/db/repositories";

const adsSelector = 'script[src*="googlesyndication"], meta[name="google-adsense-account"], ins.adsbygoogle';

function parseLayout(children: ReactNode) {
  return new DOMParser().parseFromString(renderToStaticMarkup(<RootLayout>{children}</RootLayout>), "text/html");
}

describe("공개 레이아웃 분리", () => {
  beforeEach(() => {
    fixture.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID = "ca-pub-layout-fixture";
  });

  it("루트는 테마·글꼴·알림과 자식을 유지하고 공개 장식과 광고를 렌더링하지 않는다", () => {
    const dom = parseLayout(<p>공통 화면</p>);

    expect(dom.documentElement.lang).toBe("ko");
    const preloaded = [...dom.querySelectorAll('link[rel="preload"][as="font"]')];
    expect(preloaded.map((link) => link.getAttribute("href"))).toEqual([...PRELOAD_FONTS]);
    // crossorigin 이 없으면 브라우저가 미리 받은 글꼴을 버리고 한 번 더 받는다
    expect(preloaded.every((link) => link.hasAttribute("crossorigin"))).toBe(true);
    expect(dom.querySelector('[data-testid="theme"]')?.textContent).toBe("공통 화면");
    expect(dom.querySelector('[data-testid="toaster"]')).not.toBeNull();
    expect(dom.querySelector("header, footer")).toBeNull();
    expect(dom.querySelectorAll(adsSelector)).toHaveLength(0);
  });

  it("공개 화면만 탐색·푸터와 설정된 광고를 렌더링한다", () => {
    const dom = parseLayout(
      <BlogLayout>
        <p>공개 본문</p>
      </BlogLayout>,
    );

    expect(dom.querySelector("header")?.textContent).toBe("공개 탐색");
    expect(dom.querySelector("footer")?.textContent).toBe("공개 안내");
    expect(dom.querySelector("main")?.textContent).toBe("공개 본문");
    expect(dom.querySelector('meta[name="google-adsense-account"]')?.getAttribute("content")).toBe(
      "ca-pub-layout-fixture",
    );
    expect(dom.querySelector('script[src*="googlesyndication"]')?.getAttribute("src")).toBe(
      "https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-layout-fixture",
    );
  });

  it("공개 레이아웃은 글을 조회하지 않아 DB 가 꺼져도 화면을 막지 않는다", () => {
    const dom = parseLayout(
      <BlogLayout>
        <p>공개 본문</p>
      </BlogLayout>,
    );

    expect(dom.querySelector("main")?.textContent).toBe("공개 본문");
    expect(getRepositories).not.toHaveBeenCalled();
  });

  it("광고 설정이 없으면 공개 화면에서도 광고를 생략한다", () => {
    fixture.env.NEXT_PUBLIC_GOOGLE_ADSENSE_ID = undefined;
    const dom = parseLayout(
      <BlogLayout>
        <p>공개 본문</p>
      </BlogLayout>,
    );

    expect(dom.querySelectorAll(adsSelector)).toHaveLength(0);
    expect(dom.querySelector("header")).not.toBeNull();
  });

  it("공개 canonical·색인·공유 이미지 기본값을 공개 route group에 유지한다", () => {
    expect(blogMetadata.metadataBase?.toString()).toBe("https://example.test/");
    expect(blogMetadata.alternates?.canonical).toBe("https://example.test");
    expect(blogMetadata.robots).toMatchObject({ index: true, follow: true });
    expect(blogMetadata.openGraph).toMatchObject({
      url: "https://example.test",
      images: [{ url: "https://example.test/opengraph-image", width: 1200, height: 630, alt: SITE.title }],
    });
    expect(blogMetadata.twitter).toMatchObject({ images: ["https://example.test/opengraph-image"] });
    expect(rootMetadata.robots).toEqual({ index: false, follow: false });
    expect(rootMetadata.alternates).toBeNull();
    expect(rootMetadata.openGraph).toEqual({ images: [] });
    expect(rootMetadata.twitter).toEqual({ images: [] });
    expect(notFoundMetadata.robots).toEqual({ index: false, follow: false });
    expect(notFoundMetadata.alternates).toBeNull();
    expect(notFoundMetadata.openGraph).toEqual({ images: [] });
    expect(notFoundMetadata.twitter).toEqual({ images: [] });
  });

  it("홈과 카테고리는 이동 전 공개 OG 이미지 경로를 사용한다", async () => {
    const { metadata: homeMetadata } = await import("./(blog)/page");
    const { metadata: categoriesMetadata } = await import("./(blog)/categories/page");

    expect(homeMetadata.openGraph).toMatchObject({
      title: SITE.title,
      url: "https://example.test",
      images: [{ url: "https://example.test/opengraph-image", width: 1200, height: 630 }],
    });
    expect(categoriesMetadata.openGraph).toMatchObject({
      images: [{ url: "https://example.test/categories/opengraph-image", width: 1200, height: 630 }],
    });
  });
});

// 모듈을 다시 불러오므로 다른 테스트가 느려지지 않게 마지막에 둔다.
describe("네이버 소유 확인", () => {
  it.each([
    ["값이 있으면 네이버 소유 확인 태그를 넣는다", "naver-fixture", { "naver-site-verification": "naver-fixture" }],
    ["값이 없으면 네이버 소유 확인 태그를 넣지 않는다", undefined, undefined],
  ])("%s", async (_name, value, expected) => {
    fixture.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION = value;
    vi.resetModules();
    const { metadata } = await import("./(blog)/layout");

    expect(metadata.verification?.other).toEqual(expected);
  });
});
