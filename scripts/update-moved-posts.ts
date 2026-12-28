import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { shouldSyncFile } from "../src/infra/github/file-filter";
import { extractTitle } from "../src/lib/markdown";
import { movedPostKey } from "../src/lib/moved-posts";

// 글 저장소의 git 이력에서 옮긴 글을 찾아 src/lib/moved-posts.json 에 더한다.
//
//   pnpm moved-posts <글 저장소 경로>          새로 옮긴 글을 표에 더한다
//   pnpm moved-posts <글 저장소 경로> --check  표를 고치지 않고, 고칠 것이 있으면 종료 코드 1 로 끝난다
//
// 저장소의 origin/main 을 읽는다. fetch 는 하지 않으므로 먼저 받아 둔다.
// 같은 글인지 확신하지 못한 이동은 표에 넣지 않고 출력한다. 두 글을 읽어 보고 맞으면 표에 직접 적는다.

const REF = "origin/main";
const TABLE_FILE = path.join(__dirname, "../src/lib/moved-posts.json");

// 옛 글의 세 낱말 묶음이 지금 글에 이만큼 남아 있으면 같은 글로 본다.
const MIN_KEPT_CONTENT = 0.5;

// 옛 파일 이름에 공개하지 않기로 한 상품이나 서비스 이름이 있던 글. 이 저장소에 그 이름이 다시 나오지 않게 표에 넣지 않는다.
const TARGETS_WITH_PRIVATE_OLD_NAME = new Set([
  "task/ai-service-team/document-parser.md",
  "task/nsc-slot/slot-21-cluster-tumbling-merge.md",
  "task/nsc-slot/slot-33-linkgame-disk-multiplier.md",
]);

export type MovedPostTable = Record<string, string>;

interface Rename {
  commit: string;
  from: string;
  to: string;
}

export interface Move {
  from: string;
  to: string;
  oldTitle: string | null;
  newTitle: string | null;
  /** 옛 글의 내용이 지금 글에 남은 비율. 0 부터 1 까지 */
  keptContent: number;
}

export interface FoundMoves {
  confirmed: Move[];
  /** 제목도 내용도 달라 사람이 확인할 이동 */
  uncertain: Move[];
  livePaths: string[];
}

function git(repo: string, ...args: string[]): string {
  return execFileSync("git", ["-C", repo, ...args], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
}

/** 이름 변경을 오래된 것부터 돌려준다. */
function readRenames(repo: string): Rename[] {
  const log = git(
    repo,
    "log",
    REF,
    "--topo-order",
    "--reverse",
    "-M50%",
    "--diff-filter=R",
    "--name-status",
    "-z",
    "--format=%x01%H",
  );
  return log
    .split("\x01")
    .slice(1)
    .flatMap((entry) => {
      const [commit, ...fields] = entry
        .split("\0")
        .map((field) => field.replace(/^\n/, ""))
        .filter(Boolean);
      const renames: Rename[] = [];
      // 상태(R100), 옛 경로, 새 경로가 차례로 나온다.
      for (let i = 0; i + 2 < fields.length; i += 3) {
        renames.push({ commit, from: fields[i + 1], to: fields[i + 2] });
      }
      return renames;
    });
}

/** 글이었던 경로. README 와 agents.md 는 지금 글이 아니지만 예전에는 글로 나갔으므로 포함한다. */
function wasPostPath(file: string): boolean {
  return /\.mdx?$/.test(file) && !file.split("/").some((part) => part.startsWith("."));
}

/** 그 뒤의 이름 변경을 따라가 마지막 경로를 찾는다. */
function lastPathOf(renames: Rename[], start: number): string {
  let current = renames[start].to;
  for (const { from, to } of renames.slice(start + 1)) {
    if (from === current) current = to;
  }
  return current;
}

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

function keptContentRatio(oldContent: string, newContent: string): number {
  const shingles = (text: string) => {
    const words = wordsOf(text);
    return new Set(words.slice(2).map((word, i) => `${words[i]} ${words[i + 1]} ${word}`));
  };
  const before = shingles(oldContent);
  const after = shingles(newContent);
  if (before.size === 0) return 0;
  return [...before].filter((shingle) => after.has(shingle)).length / before.size;
}

/** 부제를 붙이거나 뗀 제목도 같은 제목으로 본다. 예: "Helm" 과 "Helm: 패키지 매니저" */
function isSameTitle(a: string | null, b: string | null): boolean {
  const [short, long] = [a, b]
    .map((title) => wordsOf((title ?? "").replace("[초안]", "")))
    .sort((x, y) => x.length - y.length);
  return short.length > 0 && short.every((word, i) => word === long[i]);
}

/** 지금 있는 글로 이어지는 이동을 찾는다. 옛 경로에 지금 다른 글이 있으면 뺀다. */
export function findMoves(repo: string): FoundMoves {
  const livePaths = git(repo, "ls-tree", "-r", "--name-only", "-z", REF).split("\0").filter(shouldSyncFile);
  const live = new Set(livePaths);
  const liveKeys = new Set(livePaths.map(movedPostKey));
  const renames = readRenames(repo);

  // 같은 주소에 글이 여러 번 있었으면 마지막에 있던 글을 따른다.
  const lastRenameOf = new Map<string, number>();
  renames.forEach(({ from }, index) => {
    if (wasPostPath(from)) lastRenameOf.set(movedPostKey(from), index);
  });

  const found: FoundMoves = { confirmed: [], uncertain: [], livePaths };
  for (const [key, index] of lastRenameOf) {
    const { commit, from } = renames[index];
    const to = lastPathOf(renames, index);
    if (liveKeys.has(key) || !live.has(to) || TARGETS_WITH_PRIVATE_OLD_NAME.has(to)) continue;

    const oldContent = git(repo, "show", `${commit}^:${from}`);
    const newContent = git(repo, "show", `${REF}:${to}`);
    const move: Move = {
      from,
      to,
      oldTitle: extractTitle(oldContent),
      newTitle: extractTitle(newContent),
      keptContent: keptContentRatio(oldContent, newContent),
    };
    const same = move.keptContent >= MIN_KEPT_CONTENT || isSameTitle(move.oldTitle, move.newTitle);
    (same ? found.confirmed : found.uncertain).push(move);
  }
  return found;
}

/**
 * 표에 새 이동을 더한다. 있던 줄은 지우지 않고, 가리키던 글이 또 옮겨졌을 때만 지금 경로로 바꾼다.
 * 되돌아온 글의 줄은 자기 자신을 가리키게 되고, 화면은 그 줄을 쓰지 않는다.
 */
export function mergeMoves(table: MovedPostTable, moves: Move[], livePaths: string[]): MovedPostTable {
  const liveKeys = new Set(livePaths.map(movedPostKey));
  const merged = new Map(Object.entries(table));
  for (const { from, to } of moves) {
    const key = movedPostKey(from);
    const current = merged.get(key);
    if (current === undefined || !liveKeys.has(movedPostKey(current))) merged.set(key, to);
  }

  const follow = (start: string): string => {
    const visited = new Set<string>();
    let target = start;
    while (!liveKeys.has(movedPostKey(target)) && !visited.has(movedPostKey(target))) {
      visited.add(movedPostKey(target));
      target = merged.get(movedPostKey(target)) ?? target;
    }
    return target;
  };

  return Object.fromEntries(
    [...merged].map(([key, target]): [string, string] => [key, follow(target)]).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
}

function main(args: string[]): number {
  const check = args.includes("--check");
  const [repo] = args.filter((arg) => arg !== "--check");
  if (!repo) {
    console.error("사용법: pnpm moved-posts <글 저장소 경로> [--check]");
    return 2;
  }

  const table = JSON.parse(readFileSync(TABLE_FILE, "utf8")) as MovedPostTable;
  const { confirmed, uncertain, livePaths } = findMoves(repo);
  const merged = mergeMoves(table, confirmed, livePaths);
  const changed = Object.entries(merged).filter(([key, target]) => table[key] !== target);

  for (const [key, target] of changed) console.log(`${key} -> ${target}`);
  for (const { from, to, oldTitle, newTitle, keptContent } of uncertain) {
    if (Object.hasOwn(merged, movedPostKey(from))) continue;
    console.log(
      `확인 필요: ${from} -> ${to} ("${oldTitle}" -> "${newTitle}", 남은 내용 ${Math.round(keptContent * 100)}%)`,
    );
  }

  if (check) {
    console.log(changed.length > 0 ? `표에서 빠졌거나 낡은 이동 ${changed.length}건` : "표가 최신이다");
    return changed.length > 0 ? 1 : 0;
  }
  writeFileSync(TABLE_FILE, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(`바뀐 이동 ${changed.length}건, 모두 ${Object.keys(merged).length}건`);
  return 0;
}

if (require.main === module) {
  process.exitCode = main(process.argv.slice(2));
}
