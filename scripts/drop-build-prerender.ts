import { existsSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";

// `next build` 가 미리 그린 화면을 지운다.
//
// 이미지는 DB 없이 빌드하므로 이때 그린 화면에는 글이 없다. 남겨 두면 배포 직후 방문자에게 나간다.
// Next 는 미리 그린 파일이 없으면 첫 요청 때 화면을 만들고, 그 뒤로는 갱신 주기에 맞춰 캐시한다.
//
// 빌드가 낸 목록만으로는 화면이 DB 를 읽는지 알 수 없어서 모두 지운다.
// DB 를 읽지 않는 화면도 첫 요청 때 같은 결과로 만들어지므로 지워도 된다.

// `_not-found` 와 `_global-error` 는 Next 가 오류를 보일 때 쓰는 내부 화면이라 남긴다.
const INTERNAL_ROUTE_PREFIX = "/_";

// 화면은 html, Route Handler 와 이미지는 body 로 저장된다.
const CONTENT_SUFFIXES = [".html", ".body"];
const EXTRA_SUFFIXES = [".rsc", ".meta", ".segments"];

/** 빌드 결과 폴더에서 미리 그린 화면을 지우고 그 경로를 돌려준다. */
export function dropBuildPrerender(distDir: string): string[] {
  const manifest = JSON.parse(
    readFileSync(path.join(distDir, "prerender-manifest.json"), "utf8"),
  ) as { routes: Record<string, unknown> };
  const routes = Object.keys(manifest.routes).filter(
    (route) => !route.startsWith(INTERNAL_ROUTE_PREFIX),
  );

  // Next 가 목록이나 파일 자리를 바꾸면 빈 화면이 조용히 이미지에 남는다. 그때는 빌드를 멈춘다.
  if (routes.length === 0) {
    throw new Error(`${distDir} 의 목록에 미리 그린 화면이 없다. Next 의 빌드 결과 구조를 확인한다.`);
  }

  for (const route of routes) {
    const base = path.join(distDir, "server/app", route === "/" ? "index" : route);

    if (!CONTENT_SUFFIXES.some((suffix) => existsSync(base + suffix))) {
      throw new Error(`미리 그린 ${route} 의 파일이 ${base} 에 없다. Next 의 빌드 결과 구조를 확인한다.`);
    }
    for (const suffix of [...CONTENT_SUFFIXES, ...EXTRA_SUFFIXES]) {
      rmSync(base + suffix, { recursive: true, force: true });
    }
  }

  return routes;
}

if (require.main === module) {
  // `pnpm start` 는 앞의 폴더를, 이미지는 standalone 폴더를 쓴다.
  for (const distDir of [".next", ".next/standalone/.next"]) {
    const routes = dropBuildPrerender(distDir);
    console.log(`[drop-build-prerender] ${distDir}: ${routes.join(", ")}`);
  }
}
