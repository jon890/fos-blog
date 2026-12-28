import { AMBER_LAMP, BLUE_LAMP, LAMP_COLORS, RED_LAMP, black, white, type MaterialName } from "../drawing/colors";
import type { Drawer, IsometricPen, SceneBox } from "../drawing/isometric";
import { pickIndex, type Random } from "../drawing/random";

/**
 * 글 그림 한 장을 그리고 그림이 차지하는 범위를 돌려준다.
 * layout 은 시안과 같은 배치를 정하고, detail 은 같은 배치가 나온 글끼리 달라 보이게 하는 값을 정한다.
 * 둘을 나눠 두어 세부를 바꿔도 배치가 흔들리지 않는다.
 */
type DrawScene = (pen: IsometricPen, layout: Random, detail: Random) => SceneBox;

const filled = (count: number, lamp: Drawer) => Array<Drawer>(count).fill(lamp);
const pickLamp = (random: Random) => LAMP_COLORS[pickIndex(random, LAMP_COLORS.length)];
/** 서랍마다 불빛을 켜거나 끈다. */
const blinking = (count: number, lamp: string, random: Random): Drawer[] =>
  Array.from({ length: count }, () => (random() < 0.62 ? lamp : ""));

const sceneBox = (x0: number, x1: number, y0: number, y1: number, height: number): SceneBox => ({
  x0,
  x1,
  y0,
  y1,
  height,
});

/** 인덱스: 뿌리 페이지와 리프 페이지, 그리고 찾아낸 서랍 */
const tree: DrawScene = (pen, layout, detail) => {
  const racks = 3 + pickIndex(layout, 2);
  const found = pickIndex(layout, racks);
  const drawer = 1 + pickIndex(layout, 5);
  const racksByRow = [2 + pickIndex(detail, 4), racks];
  pen.place(-3.4, 1, 1.4, 1.4, () => pen.rack(-3.4, 1, 1.4, 1.4, 2.7, filled(5, AMBER_LAMP), "red"));
  for (const [row, count] of racksByRow.entries()) {
    for (let index = 0; index < count; index++) {
      const x = -0.8 + index * 1.25;
      const y = row * 3.1 - 0.6;
      const isFound = row === 1 && index === found;
      // 페이지마다 찬 정도가 다르다. 찾은 서랍이 있는 페이지는 언제나 가득 차 있다.
      const used = isFound ? 7 : 3 + pickIndex(detail, 5);
      pen.shadow(x, y, 1.2, 1.3, 2.2);
      pen.place(x, y, 1.2, 1.3, () => {
        const lamps = Array.from({ length: 7 }, () => pickLamp(layout));
        pen.rack(
          x,
          y,
          1.2,
          1.3,
          2.2,
          lamps.map((lamp, slot) => (slot < used ? lamp : null)),
        );
        if (isFound) pen.box(x + 0.08, y + 1.3, 0.16 + drawer * 0.27, 1, 1, 0.24, "amber");
      });
    }
  }
  return sceneBox(-3.4, 4, -0.6, 4.6, 2.4);
};

/** 로그: 파티션마다 뒤에 덧붙는 기록 */
const log: DrawScene = (pen, layout, detail) => {
  for (let partition = 0; partition < 3; partition++) {
    const records = 4 + pickIndex(layout, 4);
    const consumed = 1 + pickIndex(detail, records - 1);
    const y = partition * 1.9;
    pen.floor(-3.6, y - 0.15, 9.4, 1.5, white(0.12));
    for (let index = 0; index < records; index++) {
      const x = -3.4 + index * 1.15;
      const height = 0.7 + pickIndex(detail, 4) * 0.16;
      const material = index === records - 1 ? "amber" : index < consumed ? "steel" : "ivory";
      pen.shadow(x, y, 1, 1.2, height);
      pen.place(x, y, 1, 1.2, () => pen.box(x, y, 0, 1, 1.2, height, material));
    }
  }
  return sceneBox(-3.6, 5.6, 0, 5, 1);
};

/** 풀: 빌려 간 것과 남은 것 */
const pool: DrawScene = (pen, layout, detail) => {
  const height = 1.7;
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 4; column++) {
      const busy = layout() < 0.45;
      const lit = 1 + pickIndex(detail, 5);
      const drawers = Array.from({ length: 5 }, (_, slot): Drawer => (busy && slot < lit ? RED_LAMP : ""));
      const x = column * 1.9 - 3;
      const y = row * 2.1;
      pen.shadow(x, y, 1.3, 1.3, height);
      pen.place(x, y, 1.3, 1.3, () => pen.rack(x, y, 1.3, 1.3, height, drawers, busy ? "amber" : "ivory"));
    }
  }
  return sceneBox(-3, 4, 0, 5.5, 1.7);
};

/** 칩: 기판 위에서 일하는 칩과 쉬는 칩 */
const chips: DrawScene = (pen, layout, detail) => {
  pen.shadow(-3, -0.4, 7, 5.4, 0.4);
  pen.box(-3, -0.4, 0, 7, 5.4, 0.35, "ink");
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 4; column++) {
      const x = -2.6 + column * 1.6;
      const y = row * 1.6;
      const busy = layout() < 0.34;
      const load = 0.55 + pickIndex(detail, 4) * 0.2;
      pen.place(x, y, 1.2, 1.2, () => {
        const height = busy ? load : 0.35;
        const z = 0.35 + height;
        pen.box(x, y, 0.35, 1.2, 1.2, height, busy ? "amber" : "ivory");
        for (let groove = 1; groove < 5; groove++) {
          const grooveX = x + groove * 0.24;
          pen.line(
            [
              [grooveX, y + 0.12, z],
              [grooveX, y + 1.08, z],
            ],
            black(0.22),
            pen.scale / 28,
          );
        }
      });
    }
  }
  return sceneBox(-3, 4, -0.4, 5, 1);
};

/** 배포: 쌓아 올린 컨테이너 */
const ship: DrawScene = (pen, layout) => {
  const materials: MaterialName[] = ["ivory", "red", "steel", "amber", "ivory"];
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 2; column++) {
      const count = 1 + pickIndex(layout, 3);
      const x = column * 3.5 - 3;
      const y = row * 1.75;
      pen.shadow(x, y, 3.2, 1.4, count);
      pen.place(x, y, 3.2, 1.4, () => {
        for (let index = 0; index < count; index++) {
          const z = index * 1.12;
          pen.box(x, y, z, 3.2, 1.4, 1.08, materials[pickIndex(layout, materials.length)]);
          for (let rib = 1; rib < 13; rib++) {
            const ribX = x + rib * 0.246;
            pen.line(
              [
                [ribX, y + 1.4, z + 0.12],
                [ribX, y + 1.4, z + 0.96],
              ],
              black(0.17),
              pen.scale / 26,
            );
          }
        }
      });
    }
  }
  return sceneBox(-3, 4.4, 0, 5, 3.3);
};

/** 큐: 처리할 차례를 기다리는 요청 */
const queue: DrawScene = (pen, layout, detail) => {
  const waiting = 3 + pickIndex(layout, 4);
  const heights = Array.from({ length: waiting }, () => 0.4 + pickIndex(detail, 4) * 0.22);
  const drawers = blinking(6, BLUE_LAMP, detail);
  const rackHeight = 1.9 + pickIndex(detail, 4) * 0.3;
  pen.box(-3.8, 1.4, 0, 7.6, 1.5, 0.35, "steel");
  for (let roller = 0; roller < 15; roller++) {
    const x = -3.6 + roller * 0.5;
    pen.line(
      [
        [x, 1.45, 0.35],
        [x, 2.85, 0.35],
      ],
      black(0.2),
      pen.scale / 24,
    );
  }
  heights.forEach((height, index) => {
    const x = -3.4 + index * 1.05;
    pen.place(x, 1.7, 0.8, 0.9, () => pen.box(x, 1.7, 0.35, 0.8, 0.9, height, index === waiting - 1 ? "red" : "amber"));
  });
  pen.shadow(3.8, 0.6, 1.7, 3, rackHeight);
  pen.place(3.9, 0.8, 1.7, 3, () => pen.rack(3.9, 0.6, 1.7, 3, rackHeight, drawers));
  return sceneBox(-3.8, 5.9, 0.6, 3.6, 1.4);
};

/** 메모리: 크기가 다른 객체가 놓인 칸 */
const heap: DrawScene = (pen, layout) => {
  pen.floor(-3.4, -0.4, 7.4, 6.4, white(0.12));
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 6; column++) {
      const kind = layout();
      if (kind < 0.22) continue;
      const x = -3.2 + column * 1.2;
      const y = row * 1.2 - 0.2;
      const height = 0.35 + layout() * 1.5;
      const material = kind > 0.88 ? "red" : kind > 0.7 ? "amber" : kind > 0.55 ? "steel" : "ivory";
      pen.shadow(x, y, 1.05, 1.05, height);
      pen.place(x, y, 1.05, 1.05, () => pen.box(x, y, 0, 1.05, 1.05, height, material));
    }
  }
  return sceneBox(-3.4, 4, -0.4, 6, 1.2);
};

/** 계층: 기둥으로 받친 판과 그 위의 부품 */
const layers: DrawScene = (pen, layout, detail) => {
  const count = 3 + pickIndex(layout, 2);
  const highlighted = pickIndex(layout, count);
  const pillars = [
    [-2.1, 3.7],
    [2.5, 3.7],
    [2.5, 0.3],
    [0.2, 2],
  ] as const;
  const parts = Array.from({ length: 6 }, (_, index) => ({
    x: -1.9 + (index % 3) * 1.8,
    y: 0.5 + Math.floor(index / 3) * 2,
    height: pickIndex(detail, 4) * 0.22,
    material: (detail() < 0.3 ? "red" : "steel") as MaterialName,
  }));
  pen.shadow(-2.4, 0, 5.6, 4.4, 2);
  for (let level = 0; level < count; level++) {
    const z = level * 1.05;
    // 판은 바닥 자리가 모두 같으므로 아래부터 그리도록 깊이를 층수로 정한다.
    pen.place(0, level * 99, 0, 0, () => {
      pen.box(-2.4, 0, z, 5.6, 4.4, 0.42, level === highlighted ? "amber" : "ivory");
      if (level < count - 1) {
        for (const [x, y] of pillars) pen.box(x, y, z + 0.42, 0.4, 0.4, 0.63, "steel");
        return;
      }
      for (const { x, y, height, material } of parts) {
        if (height > 0) pen.box(x, y, z + 0.42, 1.1, 1.2, height, material);
      }
    });
  }
  return sceneBox(-2.4, 3.2, 0, 4.4, count * 1.05);
};

/** 저장 장치: 겹쳐 쌓은 원판 */
const disk: DrawScene = (pen, layout, detail) => {
  for (let index = 0; index < 3; index++) {
    const x = -2.2 + index * 3;
    const y = 1.6 + (index % 2) * 1.4;
    const count = 2 + pickIndex(layout, 3);
    const marked = pickIndex(detail, count + 1);
    const base: MaterialName = index === 1 ? "ivory" : "steel";
    const accent: MaterialName = index === 1 ? "amber" : "ivory";
    pen.place(x - 1, y - 1, 2, 2, () => {
      for (let level = 0; level < count; level++) {
        const onTop = index === 1 && level === count - 1;
        pen.disk(x, y, level * 0.74, 1.3, 0.6, onTop || level === marked ? accent : base);
      }
    });
  }
  return sceneBox(-3.6, 5.2, 0.2, 4.4, 3);
};

/** 에이전트: 가운데 조정자와 둘러싼 작업자 */
const agents: DrawScene = (pen, layout, detail) => {
  const seats = [
    [-3.2, -0.2],
    [-3.2, 4.4],
    [2.8, -0.2],
    [2.8, 4.4],
    [-0.2, 5.4],
    [-0.2, -1.4],
  ] as const;
  const workers = seats.slice(0, 4 + pickIndex(layout, 3));
  for (const [x, y] of workers) {
    pen.line(
      [
        [0.4, 2.6],
        [0.4, y + 0.6],
        [x + 0.6, y + 0.6],
      ],
      white(0.55),
      pen.scale * 0.09,
    );
  }
  pen.shadow(-0.6, 1.6, 2, 2, 2.8);
  pen.place(-0.6, 1.6, 2, 2, () => pen.rack(-0.6, 1.6, 2, 2, 2.8, filled(5, AMBER_LAMP), "red"));
  const active = pickIndex(layout, workers.length);
  workers.forEach(([x, y], index) => {
    const drawers = blinking(4, BLUE_LAMP, detail);
    const height = 0.95 + pickIndex(detail, 4) * 0.4;
    pen.shadow(x, y, 1.3, 1.3, height);
    pen.place(x, y, 1.3, 1.3, () => pen.rack(x, y, 1.3, 1.3, height, drawers, index === active ? "amber" : "ivory"));
  });
  return sceneBox(-3.2, 4.4, -1.4, 6, 2);
};

/** 책상: 쌓아 둔 문서 */
const desk: DrawScene = (pen, layout) => {
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 5; column++) {
      const x = -3 + column * 1.45;
      const y = row * 2;
      const sheets = 1 + pickIndex(layout, 6);
      pen.shadow(x, y, 1.2, 1.4, sheets * 0.3);
      pen.place(x, y, 1.2, 1.4, () => {
        for (let sheet = 0; sheet < sheets; sheet++) {
          const marked = sheet === sheets - 1 && layout() < 0.35;
          const material = marked ? "amber" : (row + column) % 4 === 0 ? "steel" : "ivory";
          pen.box(x, y, sheet * 0.32, 1.2, 1.4, 0.26, material);
        }
      });
    }
  }
  return sceneBox(-3, 4.4, 0, 5.4, 1.9);
};

export const COVER_SCENES = {
  tree,
  log,
  pool,
  chips,
  ship,
  queue,
  heap,
  layers,
  disk,
  agents,
  desk,
} satisfies Record<string, DrawScene>;

export type CoverSceneName = keyof typeof COVER_SCENES;

/** 제목의 개념을 가장 잘 보여 주는 장면. 위에 있을수록 먼저 맞춰 본다. */
const SCENE_BY_CONCEPT: readonly (readonly [RegExp, CoverSceneName])[] = [
  [/에이전트|agent|스킬|비서|MCP|하네스|harness/i, "agents"],
  [/인덱스|index|B\+|실행 계획|옵티마이저|쿼리|SQL|JPA/i, "tree"],
  [/kafka|파티션|오프셋|로그|이벤트|outbox|CDC|binlog/i, "log"],
  [/풀|pool|스레드|thread|커넥션|동시성|락|lock/i, "pool"],
  [/GPU|CUDA|vLLM|배칭|모델|LLM|추론|임베딩|토큰/i, "chips"],
  [/쿠버네티스|kubernetes|k8s|컨테이너|docker|pod|배포|helm|gateway/i, "ship"],
  [/큐|queue|rabbit|비동기|async|스케줄|요청|신호|종료|시그널|재시도|HTTP|gRPC/i, "queue"],
  [/메모리|heap|GC|JVM|캐시|cache|redis/i, "heap"],
  [/아키텍처|설계|계층|도메인|DDD|MSA|패턴/i, "layers"],
  [/트랜잭션|스토리지|디스크|백업|MySQL|Postgre|InnoDB|DB/i, "disk"],
];

/** 제목에서 아는 개념을 찾지 못하면 주제가 정한 장면을 쓴다. */
export function pickCoverScene(title: string, topicScene: CoverSceneName): CoverSceneName {
  return SCENE_BY_CONCEPT.find(([pattern]) => pattern.test(title))?.[1] ?? topicScene;
}
