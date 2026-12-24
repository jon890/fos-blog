import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LightboxImage } from "./LightboxImage";

function imageSrc(src: string) {
  const html = renderToStaticMarkup(<LightboxImage src={src} alt="그림" />);
  return /<img[^>]* src="([^"]*)"/.exec(html)?.[1];
}

describe("LightboxImage", () => {
  it("이미지 최적화를 허용하지 않은 주소의 이미지는 원본 주소로 불러온다", () => {
    const src = "https://img.shields.io/badge/java-21-blue";
    expect(imageSrc(src)).toBe(src);
  });

  it("글 저장소의 이미지는 최적화한 주소로 불러온다", () => {
    expect(imageSrc("https://raw.githubusercontent.com/o/r/main/a.png")).toContain(
      "/_next/image?url=",
    );
  });
});
