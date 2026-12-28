import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { LIST_SIZE, renderSceneSvg, toPng, type Scene } from "./thumbnail/render";

// 글 저장소의 장면 파일로 대표 이미지를 만든다. 장면 파일의 형식은 docs/features/post-cards/design.md 에 있다.
//
//   pnpm thumbnail <장면.scene.ts> [<출력.png>] [--preview]
//
// 출력을 적지 않으면 장면 파일 옆에 <이름>.png 로 쓴다.
// --preview 는 글 목록에서 보이는 크기의 이미지를 임시 폴더에 함께 만들고 그 경로를 알려 준다.

/** 그림이 틀의 이 비율보다 좁거나 낮으면 작은 카드에서 알아보기 어렵다. */
const SMALLEST_COVERAGE = 0.6;

const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;

async function loadScene(file: string): Promise<Scene> {
  const loaded = await import(pathToFileURL(file).href);
  // 글 저장소에는 package.json 이 없어 CommonJS 로 읽히고, 그러면 default 가 한 겹 더 생긴다.
  return loaded.default?.default ?? loaded.default;
}

async function main(args: string[]): Promise<number> {
  const options = args.filter((arg) => arg.startsWith("--"));
  const [source, target, ...rest] = args.filter((arg) => !arg.startsWith("--"));
  if (!source || !source.endsWith(".ts") || rest.length > 0 || options.some((option) => option !== "--preview")) {
    console.error("사용법: pnpm thumbnail <장면.scene.ts> [<출력.png>] [--preview]");
    return 2;
  }

  const sceneFile = path.resolve(source);
  const outputFile = path.resolve(target ?? sceneFile.replace(/(\.scene)?\.ts$/, ".png"));
  const { svg, coverage } = renderSceneSvg(await loadScene(sceneFile));
  const image = await toPng(svg);
  writeFileSync(outputFile, image);
  console.log(`${outputFile} (${Math.ceil(image.length / 1024)}KB)`);
  console.log(`그림이 차지하는 비율: 가로 ${percent(coverage.width)}, 세로 ${percent(coverage.height)}`);
  if (Math.min(coverage.width, coverage.height) < SMALLEST_COVERAGE) {
    console.log("한쪽이 많이 비었다. 물체를 x 와 y 두 방향으로 고르게 두면 더 크게 그려진다.");
  }

  if (options.includes("--preview")) {
    const folder = path.join(tmpdir(), "fos-blog-thumbnails");
    mkdirSync(folder, { recursive: true });
    const { width, height } = LIST_SIZE;
    const previewFile = path.join(folder, `${path.basename(outputFile, ".png")}-${width}x${height}.png`);
    writeFileSync(previewFile, await toPng(svg, LIST_SIZE));
    console.log(`목록 크기: ${previewFile}`);
  }
  return 0;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  },
);
