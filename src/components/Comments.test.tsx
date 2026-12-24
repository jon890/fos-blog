// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CommentData } from "@/components/comments/types";
import { Comments } from "./Comments";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const POST_SLUG = "AI/글.md";

function createComment(id: number, content: string): CommentData {
  return {
    id,
    postSlug: POST_SLUG,
    nickname: `작성자${id}`,
    content,
    createdAt: "2026-08-05T00:00:00.000Z",
    updatedAt: "2026-08-05T00:00:00.000Z",
  };
}

function respond(body: unknown, ok = true) {
  return { ok, json: async () => body };
}

function createDeferred<T>() {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const fetchMock = vi.fn();

function contentBox() {
  return screen.getByRole<HTMLTextAreaElement>("textbox", { name: "내용" });
}

function fillCreateForm(content: string) {
  fireEvent.change(screen.getByRole("textbox", { name: "닉네임" }), { target: { value: "둘리" } });
  fireEvent.change(screen.getByLabelText("비밀번호"), { target: { value: "1234" } });
  fireEvent.change(contentBox(), { target: { value: content } });
}

function clickCommentAction(content: string, name: "댓글 수정" | "댓글 삭제") {
  const item = screen
    .getAllByText(content)
    .find((element) => element.tagName === "P")!.parentElement!;
  fireEvent.click(within(item).getByRole("button", { name }));
}

async function renderWithComments(...comments: CommentData[]) {
  fetchMock.mockResolvedValueOnce(respond({ comments }));
  render(<Comments postSlug={POST_SLUG} />);
  await screen.findByRole("heading", { name: `댓글 (${comments.length})` });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("Comments", () => {
  it("등록에 실패하면 작성한 내용을 지우지 않는다", async () => {
    await renderWithComments(createComment(1, "첫 댓글"));
    fetchMock.mockResolvedValueOnce(respond({ error: "실패" }, false));

    fillCreateForm("길게 쓴 댓글");
    fireEvent.click(screen.getByRole("button", { name: "댓글 작성" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "댓글 작성" }).hasAttribute("disabled")).toBe(false),
    );
    expect(contentBox().value).toBe("길게 쓴 댓글");
  });

  it("등록에 성공하면 작성 폼을 비운다", async () => {
    await renderWithComments(createComment(1, "첫 댓글"));
    fetchMock.mockResolvedValueOnce(respond({ comment: createComment(2, "새 댓글") }));

    fillCreateForm("새 댓글");
    fireEvent.click(screen.getByRole("button", { name: "댓글 작성" }));

    await screen.findByRole("heading", { name: "댓글 (2)" });
    await waitFor(() => expect(contentBox().value).toBe(""));
  });

  describe("수정 폼의 내용", () => {
    it("수정할 댓글의 내용으로 시작한다", async () => {
      await renderWithComments(createComment(1, "첫 댓글"), createComment(2, "둘째 댓글"));

      clickCommentAction("첫 댓글", "댓글 수정");
      expect(contentBox().value).toBe("첫 댓글");

      clickCommentAction("둘째 댓글", "댓글 수정");
      expect(contentBox().value).toBe("둘째 댓글");
    });

    it("수정을 취소하면 쓰던 새 댓글이 남아 있다", async () => {
      await renderWithComments(createComment(1, "첫 댓글"));
      fillCreateForm("쓰던 댓글");

      clickCommentAction("첫 댓글", "댓글 수정");
      fireEvent.click(screen.getByRole("button", { name: "취소" }));

      expect(contentBox().value).toBe("쓰던 댓글");
    });
  });
});
