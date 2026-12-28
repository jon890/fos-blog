import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { dropBuildPrerender } from "./drop-build-prerender";

let distDir: string;

function write(file: string, content = "") {
  const target = path.join(distDir, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, content);
}

function writeManifest(...routes: string[]) {
  write("prerender-manifest.json", JSON.stringify({ routes: Object.fromEntries(routes.map((route) => [route, {}])) }));
}

const exists = (file: string) => existsSync(path.join(distDir, "server/app", file));

describe("빌드가 미리 그린 화면 삭제", () => {
  beforeEach(() => {
    distDir = mkdtempSync(path.join(tmpdir(), "drop-build-prerender-"));
  });

  afterEach(() => {
    rmSync(distDir, { recursive: true, force: true });
  });

  it("목록에 있는 화면과 이미지를 지우고 서버 코드는 남긴다", () => {
    writeManifest("/", "/posts/latest", "/categories/opengraph-image");
    for (const file of [
      "index.html",
      "index.rsc",
      "index.meta",
      "index.segments/_tree.segment.rsc",
      "page.js",
      "posts/latest.html",
      "posts/latest.rsc",
      "posts/latest.meta",
      "posts/latest/page.js",
      "categories/opengraph-image.body",
      "categories/opengraph-image.meta",
      "categories/opengraph-image/route.js",
    ])
      write(`server/app/${file}`);

    expect(dropBuildPrerender(distDir)).toEqual(["/", "/posts/latest", "/categories/opengraph-image"]);

    for (const file of [
      "index.html",
      "index.rsc",
      "index.meta",
      "index.segments",
      "posts/latest.html",
      "posts/latest.rsc",
      "posts/latest.meta",
      "categories/opengraph-image.body",
      "categories/opengraph-image.meta",
    ])
      expect(exists(file), file).toBe(false);
    for (const file of ["page.js", "posts/latest/page.js", "categories/opengraph-image/route.js"]) {
      expect(exists(file), file).toBe(true);
    }
  });

  it("Next 가 오류를 보일 때 쓰는 내부 화면은 남긴다", () => {
    writeManifest("/", "/_not-found");
    write("server/app/index.html");
    write("server/app/_not-found.html");

    expect(dropBuildPrerender(distDir)).toEqual(["/"]);
    expect(exists("_not-found.html")).toBe(true);
  });

  it("지울 화면이 목록에 없으면 빌드를 실패시킨다", () => {
    writeManifest("/_not-found");

    expect(() => dropBuildPrerender(distDir)).toThrow("미리 그린 화면이 없다");
  });

  it("목록에 있는 화면의 파일이 예상한 자리에 없으면 빌드를 실패시킨다", () => {
    writeManifest("/", "/about");
    write("server/app/index.html");

    expect(() => dropBuildPrerender(distDir)).toThrow("미리 그린 /about 의 파일이");
  });
});
