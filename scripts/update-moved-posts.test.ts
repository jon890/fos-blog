import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { findMoves, mergeMoves, type Move } from "./update-moved-posts";

let repo: string;

function git(...args: string[]) {
  execFileSync("git", ["-C", repo, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { stdio: "pipe" });
}

function write(file: string, content: string) {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true });
  writeFileSync(path.join(repo, file), content);
}

function move(from: string, to: string) {
  mkdirSync(path.dirname(path.join(repo, to)), { recursive: true });
  renameSync(path.join(repo, from), path.join(repo, to));
}

function commit() {
  git("add", "-A");
  git("commit", "-q", "--no-gpg-sign", "-m", "글");
  git("update-ref", "refs/remotes/origin/main", "HEAD");
}

/** 글마다 낱말이 겹치지 않는 본문을 만든다. */
function article(title: string, word: string): string {
  return `# ${title}\n\n${Array.from({ length: 60 }, (_, i) => `${word}${i}`).join(" ")}\n`;
}

const pathsOf = (moves: Move[]) => moves.map(({ from, to }) => [from, to]);

describe("글 저장소의 이력에서 옮긴 글 찾기", () => {
  beforeEach(() => {
    repo = mkdtempSync(path.join(tmpdir(), "moved-posts-"));
    git("init", "-q");
  });

  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it("여러 번 옮긴 글은 모든 옛 경로를 마지막 경로로 잇고, 한글과 공백이 든 경로도 읽는다", () => {
    write("java/첫 글.md", article("첫 글", "가"));
    commit();
    move("java/첫 글.md", "java/jdbc /첫 글.md");
    commit();
    move("java/jdbc /첫 글.md", "java/jdbc/첫 글.md");
    commit();

    const { confirmed, uncertain } = findMoves(repo);

    expect(pathsOf(confirmed)).toEqual([
      ["java/첫 글.md", "java/jdbc/첫 글.md"],
      ["java/jdbc /첫 글.md", "java/jdbc/첫 글.md"],
    ]);
    expect(uncertain).toEqual([]);
  });

  it("지워진 글, 글이 아닌 파일, 옛 경로에 다른 글이 생긴 이동은 뺀다", () => {
    write("a/deleted.md", article("지울 글", "가"));
    write("a/README.md", article("소개", "나"));
    write("a/reused.md", article("자리를 비울 글", "다"));
    commit();
    move("a/deleted.md", "b/deleted.md");
    move("a/README.md", "b/README.md");
    move("a/reused.md", "b/reused.md");
    commit();
    rmSync(path.join(repo, "b/deleted.md"));
    write("A/Reused.md", article("새로 쓴 글", "라"));
    commit();

    const { confirmed, uncertain } = findMoves(repo);

    expect([...confirmed, ...uncertain]).toEqual([]);
  });

  it("옮긴 뒤 다시 쓴 글은 제목이 이어지면 같은 글로 보고, 제목도 내용도 다르면 확인할 것으로 돌린다", () => {
    write("helm.md", article("Helm", "가"));
    write("memo.md", article("메모", "나"));
    commit();
    move("helm.md", "k8s/helm.md");
    move("memo.md", "k8s/memo.md");
    commit();
    write("k8s/helm.md", article("Helm: 패키지 매니저", "다"));
    write("k8s/memo.md", article("전혀 다른 글", "라"));
    commit();

    const { confirmed, uncertain } = findMoves(repo);

    expect(pathsOf(confirmed)).toEqual([["helm.md", "k8s/helm.md"]]);
    expect(pathsOf(uncertain)).toEqual([["memo.md", "k8s/memo.md"]]);
  });
});

describe("이동 표 합치기", () => {
  const moveOf = (from: string, to: string): Move => ({ from, to, oldTitle: null, newTitle: null, keptContent: 1 });

  it("새 이동을 더하고, 이력에서 찾지 못한 줄과 사람이 고른 줄은 그대로 둔다", () => {
    const table = { "gone.md": "deleted.md", "picked.md": "b/사람이 고른 글.md" };
    const moves = [moveOf("AI/New.md", "AI/RAG/New.md"), moveOf("picked.md", "b/other.md")];

    expect(mergeMoves(table, moves, ["AI/RAG/New.md", "b/사람이 고른 글.md", "b/other.md"])).toEqual({
      "ai/new.md": "AI/RAG/New.md",
      "gone.md": "deleted.md",
      "picked.md": "b/사람이 고른 글.md",
    });
  });

  it("있던 줄이 가리키는 글이 또 옮겨졌으면 지금 경로로 바꾼다", () => {
    expect(mergeMoves({ "a.md": "b/a.md" }, [moveOf("b/a.md", "c/a.md")], ["c/a.md"])).toEqual({
      "a.md": "c/a.md",
      "b/a.md": "c/a.md",
    });
  });

  it("글을 원래 자리로 되돌려도 두 주소가 서로를 가리키지 않는다", () => {
    expect(mergeMoves({ "a.md": "b/a.md" }, [moveOf("b/a.md", "a.md")], ["a.md"])).toEqual({
      "a.md": "a.md",
      "b/a.md": "a.md",
    });
  });
});
