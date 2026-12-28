import { AMBER_LAMP, TRACE_COLOR } from "../drawing/colors";
import { boxOutline, type Drawer, type IsometricPen, type SceneBox, type SpacePoint } from "../drawing/isometric";
import { clamp, easeOut } from "../drawing/motion";
import { containsPoint } from "../drawing/outline";
import { PAGE_CAPACITY, PostIndex, type PostLocation } from "./post-index";
import type { HeroScene, ReportProgress } from "./scene";
import type { HeroLabel, HeroPost, HeroTarget, HeroTopic } from "./types";

const LEAF_X = 2.3;
const LEAF_WIDTH = 1.16;
const LEAF_DEPTH = 1.3;
const LEAF_HEIGHT = 2.5;
const LEAF_GAP = 0.04;
const BRANCH_SIZE = 1.5;
const BRANCH_HEIGHT = 2.9;
const ROOT_SIZE = 1.7;
const ROOT_HEIGHT = 3;
/** 위층 페이지는 한 층마다 이만큼 왼쪽에 놓는다. */
const LEVEL_GAP = 3.9;
const TRAY_HEIGHT = 3.35;
/** 전선 길이 갈라지는 자리와 아래층 페이지 사이의 거리 */
const TRUNK_OFFSET = 1;

const SEARCH_SPEED = 9.5;
const DRAWER_SECONDS = 0.45;
const DRAWER_LENGTH = 1.05;
const REST_SECONDS = 5.2;
/** "다른 글 찾기" 가 돌아가며 고르는 글 수와 건너뛰는 간격 */
const CANDIDATES = 40;
const CANDIDATE_STRIDE = 7;

interface Page {
  x: number;
  y: number;
  size: number;
  height: number;
}

interface Search {
  post: HeroPost;
  location: PostLocation;
  path: SpacePoint[];
  lengths: number[];
  total: number;
  /** 아래층 페이지에 닿을 때까지의 거리. 첫 값이 두 번째 페이지다. */
  arrivals: number[];
}

const center = ({ x, y, size }: Page) => [x + size / 2, y + size / 2] as const;

const distance = (a: SpacePoint, b: SpacePoint) => Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] ?? 0) - (b[2] ?? 0));

const between = (a: SpacePoint, b: SpacePoint, ratio: number): SpacePoint => [
  a[0] + (b[0] - a[0]) * ratio,
  a[1] + (b[1] - a[1]) * ratio,
  (a[2] ?? 0) + ((b[2] ?? 0) - (a[2] ?? 0)) * ratio,
];

/** 글 찾기: 날짜 순서로 넣은 B+Tree 에서 뿌리부터 리프까지 페이지를 차례로 읽는다. */
export class FindScene implements HeroScene {
  readonly box: SceneBox;
  readonly zoom = 1.12;
  /** 화면의 이름표를 보고 있는 동안에는 다음 글로 넘어가지 않는다. */
  hold = false;

  private readonly index: PostIndex;
  private readonly lamps: ReadonlyMap<string, string>;
  private readonly rowGap: number;
  /** 층마다의 페이지. 0 번이 리프 바로 위, 마지막이 뿌리다. */
  private readonly levels: Page[][];
  private readonly candidates: readonly HeroPost[];
  private candidate = 0;
  private search: Search | null = null;
  private elapsed = 0;
  private pagesRead = 0;
  private hoveredLeaf: number | null = null;
  private changed = true;

  constructor(
    posts: readonly HeroPost[],
    topics: readonly HeroTopic[],
    private readonly report: ReportProgress,
  ) {
    this.index = new PostIndex(posts);
    this.lamps = new Map(topics.map(({ key, lamp }) => [key, lamp]));
    this.candidates = posts.slice(0, CANDIDATES);

    const rows = Math.ceil(this.index.leaves.length / PAGE_CAPACITY);
    // 줄이 많으면 간격을 좁혀 그림이 한쪽으로 길어지지 않게 한다.
    this.rowGap = rows <= 6 ? 3.3 : 2.4;
    this.levels = this.placeLevels();

    const columns = Math.min(PAGE_CAPACITY, this.index.leaves.length);
    const pages = this.levels.flat();
    const x0 = Math.min(LEAF_X, ...pages.map(({ x }) => x - 0.3));
    const x1 = LEAF_X + columns * LEAF_WIDTH + (columns === PAGE_CAPACITY ? 0.22 : 0);
    const y1 = (rows - 1) * this.rowGap + 1.4;
    // 글이 몇 편뿐일 때 랙 하나가 화면을 채우지 않도록 가운데에 두고 범위를 넓힌다.
    const padX = Math.max(0, 11 - (x1 - x0)) / 2;
    const padY = Math.max(0, 11 - y1) / 2;
    this.box = { x0: x0 - padX, x1: x1 + padX, y0: -padY, y1: y1 + padY, height: 2.6 };
  }

  private leafPosition(leaf: number) {
    return {
      x: LEAF_X + (leaf % PAGE_CAPACITY) * LEAF_WIDTH,
      y: Math.floor(leaf / PAGE_CAPACITY) * this.rowGap,
    };
  }

  private placeLevels(): Page[][] {
    const levels: Page[][] = [];
    const counts = this.index.internalLevels;
    counts.forEach((count, level) => {
      const isRoot = level === counts.length - 1;
      const size = isRoot ? ROOT_SIZE : BRANCH_SIZE;
      const height = isRoot ? ROOT_HEIGHT : BRANCH_HEIGHT;
      const x = -LEVEL_GAP * level;
      levels.push(
        Array.from({ length: count }, (_, index) => {
          if (level === 0) return { x, y: index * this.rowGap - 0.1, size, height };
          const children = levels[level - 1].slice(index * PAGE_CAPACITY, (index + 1) * PAGE_CAPACITY);
          const middle = (children[0].y + children[children.length - 1].y) / 2;
          return { x, y: middle - 0.05, size, height };
        }),
      );
    });
    return levels;
  }

  restart() {
    this.elapsed = 0;
    this.pagesRead = 0;
    this.changed = true;
    if (!this.search && this.candidates.length > 0) this.find(this.candidates[0]);
    else this.advancePages(0);
  }

  /** 다른 글을 찾는다. 글이 없으면 아무 일도 하지 않는다. */
  findNext() {
    if (this.candidates.length === 0) return;
    // 후보 수와 서로소인 간격으로 건너뛰어 모든 후보가 한 번씩 나오게 한다.
    const stride = this.candidates.length % CANDIDATE_STRIDE === 0 ? 1 : CANDIDATE_STRIDE;
    this.candidate = (this.candidate + stride) % this.candidates.length;
    this.find(this.candidates[this.candidate]);
  }

  private find(post: HeroPost) {
    const location = this.index.locate(post);
    if (!location) return;
    this.search = this.planSearch(post, location);
    this.elapsed = 0;
    this.pagesRead = 0;
    this.changed = true;
    this.advancePages(0);
  }

  private planSearch(post: HeroPost, location: PostLocation): Search {
    const leaf = this.leafPosition(location.leaf);
    const leafCenter = [leaf.x + LEAF_WIDTH / 2, leaf.y + LEAF_DEPTH / 2] as const;
    const path: SpacePoint[] = [];
    const arrivalIndexes: number[] = [];

    let page = 0;
    for (let level = this.levels.length - 1; level >= 0; level--) {
      const depth = this.levels.length - 1 - level;
      if (depth > 0) page = page * PAGE_CAPACITY + location.branches[depth - 1];
      const [x, y] = center(this.levels[level][page]);
      if (path.length === 0) {
        path.push([x, y, TRAY_HEIGHT]);
        continue;
      }
      const [, previousY] = path[path.length - 1];
      const trunkX = this.levels[level][page].x - TRUNK_OFFSET;
      path.push([trunkX, previousY, TRAY_HEIGHT], [trunkX, y, TRAY_HEIGHT], [x, y, TRAY_HEIGHT]);
      arrivalIndexes.push(path.length - 1);
    }
    path.push([leafCenter[0], leafCenter[1], TRAY_HEIGHT], [leafCenter[0], leafCenter[1], LEAF_HEIGHT]);
    if (this.levels.length > 0) arrivalIndexes.push(path.length - 1);

    const lengths = path.map((point, index) => (index === 0 ? 0 : distance(path[index - 1], point)));
    const until = (last: number) => lengths.slice(0, last + 1).reduce((sum, length) => sum + length, 0);
    return {
      post,
      location,
      path,
      lengths,
      total: until(path.length - 1),
      arrivals: arrivalIndexes.map(until),
    };
  }

  private get traveled() {
    return this.elapsed * SEARCH_SPEED;
  }

  /** 글을 찾은 뒤 서랍이 나온 정도. 아직 찾는 중이면 0 이다. */
  private get opened() {
    if (!this.search || this.traveled < this.search.total) return 0;
    return easeOut(clamp((this.elapsed - this.search.total / SEARCH_SPEED) / DRAWER_SECONDS));
  }

  private advancePages(seconds: number) {
    if (!this.search) return;
    this.elapsed += seconds;
    const pagesRead = 1 + this.search.arrivals.filter((arrival) => this.traveled >= arrival).length;
    if (pagesRead === this.pagesRead) return;
    this.pagesRead = pagesRead;
    this.report({
      kind: "find",
      post: this.search.post,
      depth: this.index.shape.depth,
      pagesRead,
      branches: this.search.location.branches.map((branch) => branch + 1),
    });
  }

  advance(seconds: number) {
    if (!this.search) return this.takeChanged();
    const settled = this.opened === 1;
    this.advancePages(seconds);
    const rested = this.elapsed > this.search.total / SEARCH_SPEED + REST_SECONDS;
    if (rested && this.hoveredLeaf === null && !this.hold) this.findNext();
    return this.takeChanged() || !settled;
  }

  private takeChanged() {
    const changed = this.changed;
    this.changed = false;
    return changed;
  }

  finish() {
    if (!this.search) return;
    this.elapsed = 0;
    this.advancePages(this.search.total / SEARCH_SPEED + DRAWER_SECONDS + 0.001);
  }

  drawStill(pen: IsometricPen, rise: number) {
    const rises = (order: number) => easeOut(clamp((rise * 1.7 - order * 0.055) / 0.7));
    const { leaves } = this.index;
    const rootLevel = this.levels.length - 1;
    const rowCount = Math.ceil(leaves.length / PAGE_CAPACITY);
    const rowLength = (row: number) => Math.min(PAGE_CAPACITY, leaves.length - row * PAGE_CAPACITY);
    // 줄이 아주 많아도 마지막 줄까지 제때 올라오게 한다.
    const rowDelay = Math.min(1, 6 / rowCount);

    for (let row = 0; row < rowCount; row++) {
      pen.shadow(LEAF_X, row * this.rowGap, LEAF_WIDTH * rowLength(row), LEAF_DEPTH, LEAF_HEIGHT);
    }
    for (const { x, y, size, height } of this.levels.flat()) pen.shadow(x, y, size, size, height);

    this.levels.forEach((pages, level) => {
      const childCount = level === 0 ? leaves.length : this.levels[level - 1].length;
      const isRoot = level === rootLevel;
      pages.forEach(({ x, y, size, height }, index) => {
        const drawers = Array.from({ length: isRoot && level > 0 ? childCount : PAGE_CAPACITY }, (_, slot): Drawer =>
          index * PAGE_CAPACITY + slot < childCount ? AMBER_LAMP : null,
        );
        pen.place(x, y, size, size, () =>
          pen.rack(x, y, size, size, height, drawers, isRoot ? "red" : "ink", rises(isRoot ? 0 : 2 + index * rowDelay)),
        );
      });
    });
    leaves.forEach((posts, leaf) => {
      const { x, y } = this.leafPosition(leaf);
      const order = 4 + Math.floor(leaf / PAGE_CAPACITY) * rowDelay + (leaf % PAGE_CAPACITY);
      const drawers = Array.from({ length: PAGE_CAPACITY }, (_, slot): Drawer => {
        const post = posts[slot];
        return post ? (this.lamps.get(post.topic) ?? "") : null;
      });
      pen.place(x, y, LEAF_WIDTH, LEAF_DEPTH, () =>
        pen.rack(x, y, LEAF_WIDTH - LEAF_GAP, LEAF_DEPTH, LEAF_HEIGHT, drawers, "ivory", rises(order)),
      );
    });
    pen.drawPlaced();
    if (rise >= 1) this.drawTrays(pen, rowLength);
  }

  private drawTrays(pen: IsometricPen, rowLength: (row: number) => number) {
    this.levels.forEach((pages, level) => {
      if (level === 0) {
        pages.forEach((page, row) => {
          const [x, y] = center(page);
          const from = this.levels.length > 1 ? page.x - TRUNK_OFFSET : x;
          pen.tray(
            [
              [from, y],
              [LEAF_X + (rowLength(row) - 0.5) * LEAF_WIDTH, y],
            ],
            TRAY_HEIGHT,
          );
        });
        return;
      }
      pages.forEach((page, index) => {
        const children = this.levels[level - 1].slice(index * PAGE_CAPACITY, (index + 1) * PAGE_CAPACITY);
        const [x, y] = center(page);
        const trunkX = children[0].x - TRUNK_OFFSET;
        const childY = children.map((child) => center(child)[1]);
        pen.tray(
          [
            [x, y],
            [trunkX, y],
          ],
          TRAY_HEIGHT,
        );
        pen.tray(
          [
            [trunkX, childY[0]],
            [trunkX, childY[childY.length - 1]],
          ],
          TRAY_HEIGHT,
        );
        if (level > 1) {
          for (const child of children) {
            const [childX, y2] = center(child);
            pen.tray(
              [
                [trunkX, y2],
                [childX, y2],
              ],
              TRAY_HEIGHT,
            );
          }
        }
      });
    });
  }

  drawMoving(pen: IsometricPen) {
    if (!this.search) return;
    this.drawTrace(pen, this.search);
    if (this.hoveredLeaf !== null) this.drawHoveredLeaf(pen, this.hoveredLeaf);
    const opened = this.opened;
    if (opened > 0) {
      const { x, y, z, height } = this.drawerPosition(this.search.location);
      pen.box(
        x + LEAF_WIDTH * 0.07,
        y,
        z + height * 0.06,
        LEAF_WIDTH * 0.8,
        DRAWER_LENGTH * opened,
        height * 0.86,
        "amber",
      );
    }
  }

  private drawTrace(pen: IsometricPen, { path, lengths, total }: Search) {
    let left = Math.min(this.traveled, total);
    const trace: SpacePoint[] = [path[0]];
    for (let index = 1; index < path.length; index++) {
      if (left < lengths[index]) {
        trace.push(between(path[index - 1], path[index], left / lengths[index]));
        break;
      }
      left -= lengths[index];
      trace.push(path[index]);
    }
    pen.line(trace, TRACE_COLOR, pen.scale * 0.11);
    if (this.traveled < total) pen.dot(trace[trace.length - 1], 0.17, "#fff3c4");
  }

  private drawHoveredLeaf(pen: IsometricPen, leaf: number) {
    const { x, y } = this.leafPosition(leaf);
    const right = x + LEAF_WIDTH - LEAF_GAP;
    const front = y + LEAF_DEPTH;
    const top = LEAF_HEIGHT;
    pen.line(
      [
        [x, front, top],
        [right, front, top],
        [right, front, 0],
        [x, front, 0],
        [x, front, top],
        [x, y, top],
        [right, y, top],
        [right, front, top],
      ],
      TRACE_COLOR,
      Math.max(1.6, pen.scale / 16),
    );
  }

  private drawerPosition({ leaf, slot }: PostLocation) {
    const { x, y } = this.leafPosition(leaf);
    const height = (LEAF_HEIGHT - 0.3) / PAGE_CAPACITY;
    return { x, y: y + LEAF_DEPTH, z: 0.16 + slot * height, height };
  }

  drawReach(pen: IsometricPen) {
    this.index.leaves.forEach((_, leaf) => {
      const { x, y } = this.leafPosition(leaf);
      const front = y + LEAF_DEPTH + DRAWER_LENGTH;
      pen.line(
        [
          [x, front],
          [x + LEAF_WIDTH, front],
        ],
        TRACE_COLOR,
        1,
      );
    });
  }

  pointAt(pen: IsometricPen, x: number, y: number): HeroTarget | null {
    const { leaves } = this.index;
    // 앞에 있는 랙이 뒤의 랙을 가리므로 뒤에서부터 본다.
    for (let leaf = leaves.length - 1; leaf >= 0; leaf--) {
      const posts = leaves[leaf];
      const at = this.leafPosition(leaf);
      const outline = boxOutline(pen, at.x, at.y, LEAF_WIDTH, LEAF_DEPTH, LEAF_HEIGHT);
      if (posts.length === 0 || !containsPoint(outline, x, y)) continue;
      this.setHoveredLeaf(leaf);
      const corner = pen.project([at.x, at.y + LEAF_DEPTH, 0]);
      const top = pen.project([at.x, at.y + LEAF_DEPTH, LEAF_HEIGHT]);
      const along = pen.project([at.x + 1, at.y + LEAF_DEPTH, 0]);
      const slope = (along[1] - corner[1]) / (along[0] - corner[0]);
      const height = (corner[1] - y + (x - corner[0]) * slope) / (corner[1] - top[1]);
      const slot = clamp(Math.floor(height * PAGE_CAPACITY), 0, posts.length - 1);
      return { kind: "post", post: posts[slot] };
    }
    this.setHoveredLeaf(null);
    return null;
  }

  private setHoveredLeaf(leaf: number | null) {
    if (leaf === this.hoveredLeaf) return;
    this.hoveredLeaf = leaf;
    this.changed = true;
  }

  clearPointer() {
    this.setHoveredLeaf(null);
  }

  label(pen: IsometricPen): HeroLabel | null {
    const opened = this.opened;
    if (!this.search || opened === 0) return null;
    const { x, y, z } = this.drawerPosition(this.search.location);
    const [labelX, labelY] = pen.project([x + LEAF_WIDTH * 0.5, y + DRAWER_LENGTH * opened, z]);
    return { target: { kind: "post", post: this.search.post }, x: labelX + 14, y: labelY + 8, opacity: opened };
  }
}
