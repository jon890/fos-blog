import { AMBER_LAMP, BLUE_LAMP, MATERIALS, PANEL_COLOR, TRACE_COLOR, white } from "../drawing/colors";
import type { Drawer, IsometricPen, SceneBox, SpacePoint } from "../drawing/isometric";
import { clamp, easeOut } from "../drawing/motion";
import { FALL_SECONDS, QUEUE_CAPACITY, QueueSimulation, WORKER_COUNT, slotX, type Work } from "./queue-simulation";
import type { HeroScene, ReportProgress } from "./scene";
import type { QueueProgress } from "./types";

const QUEUE_Y = 3.9;
const CLIENT = { x: -4.2, y: QUEUE_Y - 0.9, width: 1.5, depth: 2.4, height: 2.2 };
const WORKER = { x: 9.2, width: 1.7, depth: 1.5, height: 2.5, drawers: 6 };
const DATABASE = { x: 16, y: 4.4 };
const TRAY_X = 12.6;
const TRAY_HEIGHT = 3.5;
const REQUEST_SIZE = 0.62;
const REQUEST_HEIGHT = 0.55;
const REPORT_SECONDS = 0.2;
const FRAME_SECONDS = 1 / 60;
/** 움직임을 줄였을 때 미리 흘려보내는 시간. DB 가 느리면 대기열이 차서 거절이 나올 만큼이다. */
const SETTLED_SECONDS = 12;
const SEED = 20;

const workerY = (index: number) => -3.6 + index * 2.9;

/** 밀린 요청: 스레드가 DB 응답을 기다리는 동안 대기열이 차고, 넘친 요청은 거절된다. */
export class QueueScene implements HeroScene {
  readonly box: SceneBox = { x0: -4.2, x1: 17.6, y0: -3.4, y1: 11.6, height: 2.6 };
  readonly zoom = 1.12;

  private readonly simulation = new QueueSimulation(SEED);
  private untilReport = 0;
  private lastReport: QueueProgress | null = null;

  constructor(private readonly report: ReportProgress) {}

  setDatabaseSlow(slow: boolean) {
    this.simulation.setDatabaseSlow(slow);
    this.untilReport = 0;
  }

  restart() {
    this.simulation.reset();
    this.lastReport = null;
    this.untilReport = 0;
    this.reportNow();
  }

  advance(seconds: number) {
    this.simulation.step(seconds);
    this.untilReport -= seconds;
    if (this.untilReport <= 0) {
      this.untilReport = REPORT_SECONDS;
      this.reportNow();
    }
    return true;
  }

  finish() {
    this.simulation.reset();
    for (let elapsed = 0; elapsed < SETTLED_SECONDS; elapsed += FRAME_SECONDS) this.simulation.step(FRAME_SECONDS);
    this.reportNow();
  }

  private reportNow() {
    const { waiting, working, rejected, averageSeconds, databaseSlow } = this.simulation;
    const next: QueueProgress = {
      kind: "queue",
      waiting: waiting.length,
      working,
      rejected,
      averageSeconds,
      databaseSlow,
    };
    const last = this.lastReport;
    const same =
      last !== null &&
      last.waiting === next.waiting &&
      last.working === next.working &&
      last.rejected === next.rejected &&
      last.averageSeconds === next.averageSeconds &&
      last.databaseSlow === next.databaseSlow;
    if (same) return;
    this.lastReport = next;
    this.report(next);
  }

  drawStill(pen: IsometricPen, rise: number) {
    const eased = easeOut(rise);
    pen.floor(-3, QUEUE_Y - 0.18, 11, 1.02, white(0.1));
    for (let slot = 0; slot < QUEUE_CAPACITY; slot++) {
      const x = slotX(slot);
      pen.outline(
        [
          [x, QUEUE_Y],
          [x + 0.64, QUEUE_Y],
          [x + 0.64, QUEUE_Y + 0.64],
          [x, QUEUE_Y + 0.64],
        ],
        white(0.5),
        1,
      );
    }
    pen.shadow(CLIENT.x, CLIENT.y, CLIENT.width, CLIENT.depth, CLIENT.height);
    for (let index = 0; index < WORKER_COUNT; index++) {
      const y = workerY(index);
      pen.shadow(WORKER.x, y, WORKER.width, WORKER.depth, WORKER.height);
      pen.line(
        [
          [7.9, QUEUE_Y + 0.32],
          [8.5, QUEUE_Y + 0.32],
          [8.5, y + 0.75],
          [WORKER.x, y + 0.75],
        ],
        white(0.28),
        pen.scale * 0.07,
      );
    }

    const clientDrawers: Drawer[] = [AMBER_LAMP, AMBER_LAMP, null, null, BLUE_LAMP];
    pen.place(CLIENT.x, CLIENT.y, CLIENT.width, CLIENT.depth, () =>
      pen.rack(CLIENT.x, CLIENT.y, CLIENT.width, CLIENT.depth, CLIENT.height, clientDrawers, "red", eased),
    );
    for (let index = 0; index < WORKER_COUNT; index++) {
      const y = workerY(index);
      const drawers = Array<Drawer>(WORKER.drawers).fill("");
      pen.place(WORKER.x, y, WORKER.width, WORKER.depth, () =>
        pen.rack(WORKER.x, y, WORKER.width, WORKER.depth, WORKER.height, drawers, "ivory", eased),
      );
    }
    pen.place(DATABASE.x - 1, DATABASE.y - 1, 2, 2, () => {
      for (let level = 0; level < 4; level++) {
        pen.disk(DATABASE.x, DATABASE.y, level * 0.72 * eased, 1.75, 0.6 * eased, "steel");
      }
    });
    pen.drawPlaced();
    if (rise < 1) return;

    pen.tray(
      [
        [TRAY_X, workerY(0) + 0.75],
        [TRAY_X, workerY(WORKER_COUNT - 1) + 0.75],
      ],
      TRAY_HEIGHT,
    );
    for (let index = 0; index < WORKER_COUNT; index++) {
      const y = workerY(index) + 0.75;
      pen.tray(
        [
          [WORKER.x + 0.85, y],
          [TRAY_X, y],
        ],
        TRAY_HEIGHT,
      );
    }
    pen.tray(
      [
        [TRAY_X, DATABASE.y],
        [DATABASE.x, DATABASE.y],
      ],
      TRAY_HEIGHT,
    );
  }

  drawMoving(pen: IsometricPen) {
    const { waiting, falling, workers } = this.simulation;
    for (const { x } of [...waiting].reverse()) {
      pen.box(x, QUEUE_Y, 0, REQUEST_SIZE, REQUEST_SIZE, REQUEST_HEIGHT, "amber");
    }
    for (const elapsed of falling) this.drawRejected(pen, elapsed / FALL_SECONDS);

    const firstBusy = workers.findIndex(Boolean);
    workers.forEach((work, index) => {
      // 일하는 스레드를 다시 그리면 앞의 랙을 덮으므로 그 앞의 랙도 모두 다시 그린다.
      if (firstBusy >= 0 && index >= firstBusy) this.drawWorker(pen, index, work);
    });
    workers.forEach((work, index) => {
      if (work) this.drawQuery(pen, index, work);
    });
  }

  private drawRejected(pen: IsometricPen, progress: number) {
    pen.painter.setOpacity(1 - progress * progress);
    pen.box(
      -2.5 + progress * 0.8,
      QUEUE_Y + 0.9 + progress * 5.2,
      Math.sin(progress * 3.1) * 0.9,
      REQUEST_SIZE,
      REQUEST_SIZE,
      REQUEST_HEIGHT,
      "red",
    );
    pen.painter.setOpacity(1);
  }

  private drawWorker(pen: IsometricPen, index: number, work: Work | null) {
    const y = workerY(index);
    const front = y + WORKER.depth;
    const progress = work ? clamp(work.elapsed / work.duration) : 0;
    const step = 2.2 / WORKER.drawers;
    pen.box(WORKER.x, y, 0, WORKER.width, WORKER.depth, WORKER.height, work ? "amber" : "ivory");
    pen.frontFace(WORKER.x + 0.13, WORKER.x + 1.57, front, 0.13, 2.38, PANEL_COLOR);
    for (let drawer = 0; drawer < WORKER.drawers; drawer++) {
      const z = 0.16 + drawer * step;
      const done = drawer / WORKER.drawers < progress;
      const color = !work ? "#cfc9b8" : done ? MATERIALS.amber.front : "#3a4552";
      pen.frontFace(WORKER.x + 0.15, WORKER.x + 1.55, front, z + step * 0.12, z + step * 0.94, color);
    }
  }

  /** 질의가 전선을 따라 DB 까지 갔다가, 응답이 오면 되돌아온다. */
  private drawQuery(pen: IsometricPen, index: number, work: Work) {
    const progress = clamp(work.elapsed / work.duration);
    const reach = Math.min(1, progress / 0.22, (1 - progress) / 0.22);
    const y = workerY(index) + 0.75;
    const corners = [
      [WORKER.x + 0.85, y],
      [TRAY_X, y],
      [TRAY_X, DATABASE.y],
      [DATABASE.x, DATABASE.y],
    ] as const;
    const lengths = corners.map((corner, at) =>
      at === 0 ? 0 : Math.abs(corner[0] - corners[at - 1][0]) + Math.abs(corner[1] - corners[at - 1][1]),
    );
    let left = reach * lengths.reduce((sum, length) => sum + length, 0);
    const path: SpacePoint[] = [[...corners[0], TRAY_HEIGHT]];
    for (let at = 1; at < corners.length; at++) {
      const [fromX, fromY] = corners[at - 1];
      const [toX, toY] = corners[at];
      const ratio = lengths[at] === 0 ? 1 : Math.min(1, left / lengths[at]);
      path.push([fromX + (toX - fromX) * ratio, fromY + (toY - fromY) * ratio, TRAY_HEIGHT]);
      if (left <= lengths[at]) break;
      left -= lengths[at];
    }
    pen.line(path, TRACE_COLOR, pen.scale * 0.1);
  }

  drawReach(pen: IsometricPen) {
    for (const progress of [0, 0.5, 0.85]) this.drawRejected(pen, progress);
  }
}
