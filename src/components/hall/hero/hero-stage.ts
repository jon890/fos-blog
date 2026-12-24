import { white } from "../drawing/colors";
import { fitAroundText, hitsText, textObstacles } from "../drawing/composition";
import { IsometricPen, boxExtent, placeBox, type Placement } from "../drawing/isometric";
import { clamp } from "../drawing/motion";
import { createOutlinePainter } from "../drawing/outline";
import type { Point, Rect, Size, Surface } from "../drawing/painter";
import { FindScene } from "./find-scene";
import { PileScene } from "./pile-scene";
import { QueueScene } from "./queue-scene";
import type { HeroScene, ReportProgress } from "./scene";
import type { HeroLabel, HeroPost, HeroSceneName, HeroTarget, HeroTopic } from "./types";

/** 이보다 좁으면 그림이 글 옆이 아니라 자기 칸을 통째로 쓴다. */
const NARROW_WIDTH = 900;
const RISE_SECONDS = 1.1;
/** 화면이 버벅여도 한 번에 이보다 많이 진행하지 않는다. */
const LONGEST_FRAME_SECONDS = 0.05;

export interface FrameClock {
  request(callback: (timestamp: number) => void): number;
  cancel(handle: number): void;
}

export interface HeroStageOptions {
  posts: readonly HeroPost[];
  topics: readonly HeroTopic[];
  still: Surface;
  moving: Surface;
  clock: FrameClock;
  reducedMotion: boolean;
  onProgress: ReportProgress;
  onLabel: (label: HeroLabel | null) => void;
}

/**
 * 첫 화면의 세 장면을 두 판에 나눠 그리고 움직임을 시작하고 멈춘다.
 * 화면과 DOM 은 모른다. 크기와 보이는지 여부는 붙이는 쪽에서 알려 준다.
 */
export class HeroStage {
  private readonly find: FindScene;
  private readonly scenes: Record<HeroSceneName, HeroScene>;
  private readonly queue: QueueScene;
  private name: HeroSceneName = "find";
  private size: Size = { width: 0, height: 0 };
  private keepClear: readonly Rect[] = [];
  private placement: Placement = { scale: 1, originX: 0, originY: 0 };
  /** 크기, 장면, 글 자리가 바뀌면 다음에 그릴 때 자리를 다시 잡는다. */
  private placed = false;
  private resized = false;
  private rise = 0;
  private stillDrawn = false;
  private movingDrawn = false;
  private active = false;
  private reducedMotion: boolean;
  private frame: number | null = null;
  private lastTimestamp: number | null = null;
  private pointer: { target: HeroTarget; x: number; y: number } | null = null;

  constructor(private readonly options: HeroStageOptions) {
    const { posts, topics, onProgress } = options;
    this.reducedMotion = options.reducedMotion;
    // 보이는 장면의 진행만 알린다.
    const reportFrom =
      (name: HeroSceneName): ReportProgress =>
      (progress) => {
        if (this.name === name) onProgress(progress);
      };
    this.find = new FindScene(posts, topics, reportFrom("find"));
    this.queue = new QueueScene(reportFrom("queue"));
    this.scenes = { find: this.find, pile: new PileScene(posts, topics, reportFrom("pile")), queue: this.queue };
  }

  private get scene() {
    return this.scenes[this.name];
  }

  /** 움직임이 돌고 있는지. 멈췄을 때 남은 예약이 없는지 확인하는 데 쓴다. */
  get running() {
    return this.frame !== null;
  }

  show(name: HeroSceneName) {
    this.scene.clearPointer?.();
    this.name = name;
    this.pointer = null;
    this.rise = 0;
    this.scene.restart();
    if (this.reducedMotion) this.scene.finish();
    this.placed = false;
    this.options.onLabel(null);
    this.refresh();
  }

  resize(size: Size, keepClear: readonly Rect[]) {
    this.size = size;
    this.keepClear = keepClear;
    this.placed = false;
    this.resized = true;
    this.refresh();
  }

  /** 화면에 보이고 탭도 열려 있을 때만 true 를 넘긴다. */
  setActive(active: boolean) {
    this.active = active;
    this.schedule();
  }

  setReducedMotion(reducedMotion: boolean) {
    if (reducedMotion === this.reducedMotion) return;
    this.reducedMotion = reducedMotion;
    if (reducedMotion) this.scene.finish();
    this.refresh();
  }

  findNext() {
    this.find.findNext();
    this.settle("find");
  }

  setDatabaseSlow(slow: boolean) {
    this.queue.setDatabaseSlow(slow);
    this.settle("queue");
  }

  /** 움직임을 줄였으면 조작한 결과의 마지막 모습으로 바로 넘어간다. */
  private settle(name: HeroSceneName) {
    if (this.name !== name) return;
    if (this.reducedMotion) this.scene.finish();
    this.movingDrawn = false;
    this.schedule();
  }

  /** 이름표를 보고 있는 동안 다음 글로 넘어가지 않게 붙잡는다. */
  holdLabel(hold: boolean) {
    this.find.hold = hold;
  }

  pointAt(x: number, y: number): HeroTarget | null {
    const target = this.scene.pointAt?.(this.pen(this.options.moving), x, y) ?? null;
    if (!target) {
      this.leave();
      return null;
    }
    this.pointer = { target, x, y };
    this.movingDrawn = false;
    this.schedule();
    return target;
  }

  leave() {
    if (!this.pointer) return;
    this.pointer = null;
    this.scene.clearPointer?.();
    if (this.name === "find") this.find.findNext();
    this.settle(this.name);
  }

  dispose() {
    this.active = false;
    this.cancel();
  }

  private pen({ painter }: Surface) {
    this.place();
    return new IsometricPen(painter, this.placement);
  }

  private place() {
    const { width, height } = this.size;
    if (this.placed || width === 0 || height === 0) return;
    this.placed = true;
    const { box, zoom } = this.scene;
    const extent = boxExtent(box);
    const narrow = width < NARROW_WIDTH;
    const room = narrow ? [width * 1.04, height - 20] : [width * 0.66, height - 96];
    const center: Point = narrow ? [width / 2, height * 0.47] : [width * 0.655, height * 0.53];
    const scale = Math.max(1, Math.min(room[0] / extent.width, room[1] / extent.height) * zoom);
    this.placement = placeBox(box, scale, center);

    const obstacles = textObstacles(this.keepClear, this.size);
    if (obstacles.length === 0) return;
    const outline = this.outlineScene();
    if (!hitsText(outline, this.placement, obstacles)) return;
    const around = fitAroundText({
      outline,
      // 시안처럼 오른쪽 끝은 조금 잘려도 된다.
      area: { left: 0, top: 8, right: width * 1.04, bottom: height - 8 },
      keepClear: obstacles,
      preferredCenter: center,
      maxScale: scale,
    });
    if (around) this.placement = around;
  }

  private outlineScene() {
    const painter = createOutlinePainter();
    const pen = new IsometricPen(painter, { scale: 1, originX: 0, originY: 0 });
    this.scene.drawStill(pen, 1);
    this.scene.drawReach?.(pen);
    return painter.toOutline();
  }

  private refresh() {
    this.stillDrawn = false;
    this.movingDrawn = false;
    this.schedule();
  }

  private cancel() {
    if (this.frame !== null) this.options.clock.cancel(this.frame);
    this.frame = null;
    this.lastTimestamp = null;
  }

  private schedule() {
    if (!this.active || this.size.width === 0 || this.size.height === 0) {
      this.cancel();
      return;
    }
    const pending = !this.stillDrawn || !this.movingDrawn;
    if (this.frame !== null || (this.reducedMotion && !pending)) return;
    this.frame = this.options.clock.request(this.tick);
  }

  private readonly tick = (timestamp: number) => {
    this.frame = null;
    const elapsed = this.lastTimestamp === null ? 0 : (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = this.reducedMotion ? null : timestamp;
    this.draw(clamp(elapsed, 0, LONGEST_FRAME_SECONDS));
    this.schedule();
  };

  private draw(seconds: number) {
    const { still, moving, onLabel } = this.options;
    if (this.resized) {
      // 지우고 다시 그리는 일을 한 프레임 안에서 끝내 크기를 바꾸는 동안 깜빡이지 않게 한다.
      still.resize(this.size);
      moving.resize(this.size);
      this.resized = false;
    }
    if (this.reducedMotion) this.rise = 1;
    const rising = this.rise < 1;
    if (rising) this.rise = clamp(this.rise + seconds / RISE_SECONDS);

    if (rising || !this.stillDrawn) {
      still.clear();
      const pen = this.pen(still);
      pen.floorGrid(this.size, white(0.075));
      this.scene.drawStill(pen, this.rise);
      this.stillDrawn = this.rise >= 1;
    }
    if (this.rise < 1) {
      moving.clear();
      this.movingDrawn = false;
      return;
    }

    const changed = !this.reducedMotion && !rising && this.scene.advance(seconds);
    if (!changed && this.movingDrawn) return;
    moving.clear();
    const pen = this.pen(moving);
    this.scene.drawMoving(pen);
    this.movingDrawn = true;
    onLabel(
      this.pointer
        ? { target: this.pointer.target, x: this.pointer.x + 20, y: this.pointer.y + 20, opacity: 1 }
        : (this.scene.label?.(pen) ?? null),
    );
  }
}
