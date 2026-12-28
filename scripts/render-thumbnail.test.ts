import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MATERIALS } from "../src/components/hall/drawing/colors";
import { TOPICS } from "../src/lib/category-meta";
import type { Kit } from "./thumbnail/kit";
import { LIST_SIZE, THUMBNAIL_SIZE, renderSceneSvg, toPng, type Scene } from "./thumbnail/render";

const scene = (draw: (kit: Kit) => void): Scene => ({ topic: "AI", draw });

const everyHelper = scene((kit) => {
  kit.zone([-4, -1], [10, 8]);
  kit.road(
    [
      [-4, 3],
      [0, 3],
      [0, 5],
    ],
    { head: true },
  );
  kit.box([-4, 0], [1, 1, 1]);
  kit.slabs([-2, 0], [0.5, 2, 2], 2, { color: ["ivory", "amber"] });
  kit.stack([1, 0], [2, 2, 0.6], ["ivory", "steel", "amber"]);
  kit.rack([4, 0], [1.5, 1.5, 2.5], ["blue", "off", "red"]);
  kit.papers([-4, 4], [1.4, 1.8], { count: 3 });
  kit.storage([-1, 5], [2, 2]);
  kit.bars([2, 5], [0.6, 1.2, 2.4]);
  kit.gate([6, 3], [2.4, 2], { closed: true });
  kit.arrow([
    [1, 1, 2.5],
    [1, 1, 4],
    [-2, 1, 4],
    [-2, 1, 2.5],
  ]);
  kit.mark([6, 4, 3], "stop");
  kit.custom([4, 3], [1, 1, 1], (pen) => pen.box(4, 3, 0, 1, 1, 1, "ink"));
});

const numbers = (text: string) => Array.from(text.matchAll(/-?\d+(?:\.\d+)?/g), ([value]) => Number(value));

/** 바탕과 바닥 눈금을 뺀 도형. 눈금의 굵기는 0.7 이고 다른 선은 이 굵기를 쓰지 않는다. */
function shapesOf(svg: string) {
  return Array.from(svg.matchAll(/<path d="([^"]*)" fill="([^"]*)"([^>]*)\/>/g), ([, d, fill, rest]) => ({
    d,
    fill,
    rest,
  }))
    .slice(1)
    .filter(({ rest }) => !rest.includes('stroke-width="0.7"'));
}

function drawnBounds(svg: string) {
  const values = shapesOf(svg).flatMap(({ d }) => numbers(d));
  const xs = values.filter((_, index) => index % 2 === 0);
  const ys = values.filter((_, index) => index % 2 === 1);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

const orderOf = (svg: string, color: string) => shapesOf(svg).findIndex(({ fill }) => fill === color);

describe("대표 이미지의 장면 그리기", () => {
  it("받침대 위에 놓은 서버는 그 높이에 그려지고 바닥에 그림자가 없다", () => {
    const onStand = (z: number) =>
      renderSceneSvg(
        scene((kit) => {
          kit.box([0, 0], [4, 4, 2]);
          kit.rack([1, 1, z], [2, 2, 2], ["blue"], "red");
        }),
      ).svg;
    const shadow = "rgba(4,10,30,.24)";
    const shadows = (svg: string) => shapesOf(svg).filter(({ fill }) => fill === shadow).length;
    expect(shadows(onStand(0))).toBe(2);
    expect(shadows(onStand(2))).toBe(1);
    // 받침대의 윗면보다 나중에 그려져 가려지지 않는다.
    expect(orderOf(onStand(2), MATERIALS.red.top)).toBeGreaterThan(orderOf(onStand(2), MATERIALS.ivory.top));
    expect(drawnBounds(onStand(2))).not.toEqual(drawnBounds(onStand(0)));
  });

  it.each([
    ["모든 도우미를 쓴 장면", everyHelper],
    ["아주 작은 상자 하나", scene((kit) => kit.box([50, -20], [0.1, 0.1, 0.1]))],
    ["한 방향으로 길게 늘어선 장면", scene((kit) => kit.slabs([0, 0], [1, 3, 2], 40))],
    ["높이 솟은 장면", scene((kit) => kit.box([0, 0], [1, 1, 60]))],
  ])("%s도 틀 밖으로 잘리지 않고, 가로나 세로 가운데 한쪽은 여백만 남기고 찬다", (_, target) => {
    const { svg, coverage } = renderSceneSvg(target);
    const { left, right, top, bottom } = drawnBounds(svg);
    expect(left).toBeGreaterThan(0);
    expect(top).toBeGreaterThan(0);
    expect(right).toBeLessThan(THUMBNAIL_SIZE.width);
    expect(bottom).toBeLessThan(THUMBNAIL_SIZE.height);
    expect(Math.max(coverage.width, coverage.height)).toBeGreaterThan(0.8);
  });

  it("긴 판을 먼저 놓든 나중에 놓든 그 앞의 작은 상자가 판에 가려지지 않는다", () => {
    const wall = (kit: Kit) => kit.box([0, 0], [10, 1, 2], "steel");
    const front = (kit: Kit) => kit.box([0, 1.5], [1, 1, 1], "amber");
    for (const order of [
      [wall, front],
      [front, wall],
    ]) {
      const { svg } = renderSceneSvg(scene((kit) => order.forEach((draw) => draw(kit))));
      expect(orderOf(svg, MATERIALS.amber.top)).toBeGreaterThan(orderOf(svg, MATERIALS.steel.top));
    }
  });

  it("공중의 화살표는 먼저 적어도 물체보다 앞에 그린다", () => {
    const { svg } = renderSceneSvg(
      scene((kit) => {
        kit.arrow([
          [0, 0, 3],
          [3, 0, 3],
        ]);
        kit.box([0, 0], [3, 3, 1], "amber");
      }),
    );
    expect(orderOf(svg, "#ffffff")).toBeGreaterThan(orderOf(svg, MATERIALS.amber.top));
  });

  it("바탕은 주제 색으로 칠한다", () => {
    const { svg } = renderSceneSvg({ ...everyHelper, topic: "devops" });
    expect(svg.match(/fill="(#[^"]*)"/)?.[1]).toBe(TOPICS.devops.color);
  });

  it("잘못 적은 장면은 무엇을 고쳐야 하는지 알려 준다", () => {
    const wrongTopic = { topic: "algorithm", draw: () => {} } as unknown as Scene;
    expect(() => renderSceneSvg(wrongTopic)).toThrow(/주제 "algorithm".*etc/);
    expect(() => renderSceneSvg(scene((kit) => kit.box([0, 0], [1, 1, 1], "blue" as "ivory")))).toThrow(
      /색 "blue".*amber/,
    );
    expect(() => renderSceneSvg(scene((kit) => kit.box([0, 0], [1, 1] as unknown as [1, 1, 1])))).toThrow(
      /숫자가 아닌/,
    );
    expect(() => renderSceneSvg(scene(() => {}))).toThrow(/그린 것이 없다/);
  });
});

describe("대표 이미지 파일", () => {
  const sizeOf = (png: Buffer) => ({ width: png.readUInt32BE(16), height: png.readUInt32BE(20) });

  it("같은 장면이면 바이트까지 같은 1600x900 팔레트 PNG 가 나오고 주제 색이 그대로 남는다", async () => {
    const [first, second] = [
      await toPng(renderSceneSvg(everyHelper).svg),
      await toPng(renderSceneSvg(everyHelper).svg),
    ];
    expect(first.equals(second)).toBe(true);
    expect(sizeOf(first)).toEqual(THUMBNAIL_SIZE);

    const paletteStart = first.indexOf("PLTE") + 4;
    const palette = first.subarray(paletteStart, paletteStart + first.readUInt32BE(paletteStart - 8));
    const colors = Array.from(
      { length: palette.length / 3 },
      (_, index) => `#${palette.subarray(index * 3, index * 3 + 3).toString("hex")}`,
    );
    expect(colors).toContain(TOPICS.AI.color);
  });

  it("목록 크기로 줄인 미리보기도 만든다", async () => {
    expect(sizeOf(await toPng(renderSceneSvg(everyHelper).svg, LIST_SIZE))).toEqual(LIST_SIZE);
  });
});

describe("thumbnail 명령", () => {
  let folder: string;
  const repository = path.join(__dirname, "..");
  const run = (...args: string[]) =>
    execFileSync(
      path.join(repository, "node_modules/.bin/tsx"),
      [path.join(__dirname, "render-thumbnail.ts"), ...args],
      {
        cwd: repository,
        encoding: "utf8",
        stdio: "pipe",
        env: { ...process.env, TMPDIR: folder },
      },
    );

  beforeEach(() => {
    folder = mkdtempSync(path.join(tmpdir(), "thumbnail-"));
  });
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it("이 저장소를 import 하지 않는 바깥의 장면 파일로, 그 옆에 같은 이름의 PNG 를 만든다", () => {
    const file = path.join(folder, "post-thumbnail.scene.ts");
    writeFileSync(file, 'export default { topic: "java", draw(kit) { kit.box([0, 0], [2, 2, 1], "amber"); } };\n');
    const output = run(file, "--preview");
    expect(readFileSync(path.join(folder, "post-thumbnail.png")).subarray(1, 4).toString()).toBe("PNG");
    const preview = path.join(folder, "fos-blog-thumbnails", "post-thumbnail-184x104.png");
    expect(output).toContain(preview);
    expect(existsSync(preview)).toBe(true);
  }, 30_000);

  it("장면을 적지 않으면 사용법을 알리고 종료 코드 2 로 끝난다", () => {
    expect(() => run()).toThrow(expect.objectContaining({ status: 2, stderr: expect.stringContaining("사용법") }));
  }, 30_000);
});
