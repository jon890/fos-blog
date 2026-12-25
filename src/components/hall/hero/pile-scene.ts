import { white, type MaterialName } from "../drawing/colors";
import { boxOutline, type IsometricPen, type SceneBox } from "../drawing/isometric";
import { containsPoint } from "../drawing/outline";
import type { HeroScene, ReportProgress } from "./scene";
import type { HeroPost, HeroTarget, HeroTopic } from "./types";

const COLUMN_GAP = 1.5;
const ROW_GAP = 1.36;
const SHEET_WIDTH = 1.12;
const SHEET_DEPTH = 0.98;
const SHEET_HEIGHT = 0.27;
const SECONDS_PER_MONTH = 1.7;
const DEFAULT_LAMP = "#a58d74";

interface Hovered {
  row: number;
  column: number;
}

/** 쌓인 기록: 한 줄이 주제, 한 칸이 달, 한 장이 글 한 편이다. */
export class PileScene implements HeroScene {
  readonly box: SceneBox;
  readonly zoom = 1;

  private readonly months: readonly string[];
  private readonly rows: readonly HeroTopic[];
  /** counts[줄][칸] = 그 주제로 그달에 쓴 글 수 */
  private readonly counts: readonly (readonly number[])[];
  private readonly postsByMonth: ReadonlyMap<string, readonly HeroPost[]>;
  private readonly tallest: number;
  private elapsed = 0;
  private current = -1;
  private hovered: Hovered | null = null;
  private changed = true;

  constructor(
    posts: readonly HeroPost[],
    topics: readonly HeroTopic[],
    private readonly report: ReportProgress,
  ) {
    const byMonth = groupBy(posts, monthOf);
    const byTopic = groupBy(posts, (post) => post.topic);
    const known = new Map(topics.map((topic) => [topic.key, topic]));
    this.postsByMonth = byMonth;
    this.months = [...byMonth.keys()].sort();
    this.rows = [...byTopic.keys()]
      .map((key) => known.get(key) ?? { key, label: key, lamp: DEFAULT_LAMP })
      .sort((a, b) => sizeOf(byTopic, b.key) - sizeOf(byTopic, a.key) || (a.key < b.key ? -1 : 1));
    this.counts = this.rows.map(({ key }) => {
      const ofTopic = groupBy(byTopic.get(key) ?? [], monthOf);
      return this.months.map((month) => sizeOf(ofTopic, month));
    });
    this.tallest = this.counts.flat().reduce((max, count) => Math.max(max, count), 0);

    const x1 = this.months.length * COLUMN_GAP - 0.2;
    const y1 = this.rows.length * ROW_GAP + 0.04;
    // 글이 몇 편뿐일 때 종이 한 장이 화면을 채우지 않도록 가운데에 두고 범위를 넓힌다.
    const padX = Math.max(0, 8 - x1) / 2;
    const padY = Math.max(0, 8 - y1) / 2;
    this.box = {
      x0: -0.4 - padX,
      x1: x1 + padX,
      y0: -0.4 - padY,
      y1: y1 + padY,
      height: Math.max(3.4, this.tallest * SHEET_HEIGHT * 0.8),
    };
  }

  restart() {
    this.elapsed = 0;
    this.current = -1;
    this.showMonth(0);
  }

  private showMonth(column: number) {
    if (column === this.current || this.months.length === 0) return;
    this.current = column;
    this.changed = true;
    const month = this.months[column];
    const posts = this.postsByMonth.get(month) ?? [];
    this.report({ kind: "pile", month, count: posts.length, topPost: posts[0] });
  }

  advance(seconds: number) {
    this.elapsed += seconds;
    // 줄 하나를 가리키는 동안에는 강조한 달도 옆의 글도 바꾸지 않는다.
    if (this.months.length > 0 && !this.hovered) {
      this.showMonth(Math.floor(this.elapsed / SECONDS_PER_MONTH) % this.months.length);
    }
    const changed = this.changed;
    this.changed = false;
    return changed;
  }

  finish() {
    this.showMonth(this.months.length - 1);
  }

  private drawStack(pen: IsometricPen, row: number, column: number, material: MaterialName, limit = Infinity) {
    const count = Math.min(this.counts[row][column] ?? 0, limit);
    if (count === 0) return;
    const [x, y] = [column * COLUMN_GAP, row * ROW_GAP];
    pen.place(x, y, SHEET_WIDTH, SHEET_DEPTH, () => {
      for (let sheet = 0; sheet < count; sheet++) {
        pen.box(x, y, sheet * SHEET_HEIGHT, SHEET_WIDTH, SHEET_DEPTH, SHEET_HEIGHT * 0.84, material);
      }
    });
  }

  drawStill(pen: IsometricPen, rise: number) {
    const width = this.months.length * COLUMN_GAP;
    this.rows.forEach(({ lamp }, row) => {
      const y = row * ROW_GAP;
      pen.floor(-0.35, y - 0.08, width + 0.1, SHEET_DEPTH + 0.16, white(0.07));
      pen.floor(-0.95, y, 0.42, SHEET_DEPTH, lamp);
    });
    const limit = rise >= 1 ? Infinity : Math.floor(rise * Math.max(26, this.tallest));
    this.counts.forEach((columns, row) =>
      columns.forEach((count, column) => {
        if (count === 0) return;
        pen.shadow(column * COLUMN_GAP, row * ROW_GAP, SHEET_WIDTH, SHEET_DEPTH, count * SHEET_HEIGHT * rise);
        this.drawStack(pen, row, column, "ivory", limit);
      }),
    );
    pen.drawPlaced();
  }

  /** 강조한 더미를 다시 그리면 앞에 있던 더미를 덮으므로, 가릴 만한 앞쪽 더미도 함께 다시 그린다. */
  drawMoving(pen: IsometricPen) {
    if (this.hovered) {
      const { row: hoveredRow } = this.hovered;
      for (let row = hoveredRow; row < this.rows.length; row++) {
        this.months.forEach((_, column) =>
          this.drawStack(pen, row, column, row === hoveredRow ? "amber" : "ivory"),
        );
      }
    } else if (this.current >= 0) {
      const reach = Math.max(3, Math.ceil((this.tallest * SHEET_HEIGHT) / 1.34));
      const last = Math.min(this.months.length - 1, this.current + reach);
      this.rows.forEach((_, row) => {
        this.drawStack(pen, row, this.current, "amber");
        for (let column = this.current + 1; column <= last; column++) this.drawStack(pen, row, column, "ivory");
      });
    }
    pen.drawPlaced();
  }

  pointAt(pen: IsometricPen, x: number, y: number): HeroTarget | null {
    // 화면에서 앞에 있는 더미부터 본다.
    for (let depth = this.rows.length + this.months.length - 2; depth >= 0; depth--) {
      for (let row = Math.min(depth, this.rows.length - 1); row >= 0; row--) {
        const column = depth - row;
        const count = this.counts[row][column] ?? 0;
        if (count === 0) continue;
        const outline = boxOutline(
          pen,
          column * COLUMN_GAP,
          row * ROW_GAP,
          SHEET_WIDTH,
          SHEET_DEPTH,
          count * SHEET_HEIGHT,
        );
        if (!containsPoint(outline, x, y)) continue;
        this.setHovered({ row, column });
        return { kind: "month", topic: this.rows[row], month: this.months[column], count };
      }
    }
    this.setHovered(null);
    return null;
  }

  private setHovered(next: Hovered | null) {
    if (next?.row !== this.hovered?.row) this.changed = true;
    this.hovered = next;
  }

  clearPointer() {
    this.setHovered(null);
  }
}

/** 오래된 브라우저에는 Map.groupBy 가 없다. */
function groupBy(posts: readonly HeroPost[], keyOf: (post: HeroPost) => string) {
  const groups = new Map<string, HeroPost[]>();
  for (const post of posts) {
    const key = keyOf(post);
    const group = groups.get(key);
    if (group) group.push(post);
    else groups.set(key, [post]);
  }
  return groups;
}

const monthOf = (post: HeroPost) => post.date.slice(0, 7);
const sizeOf = (groups: ReadonlyMap<string, readonly HeroPost[]>, key: string) => groups.get(key)?.length ?? 0;
