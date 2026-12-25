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
  it("HTML 처럼 생긴 댓글을 태그로 그리지 않고 입력한 글자 그대로 보인다", async () => {
    const content = `<img src=x onerror="alert(1)"> a < b && c`;
    await renderWithComments(createComment(1, content));

    expect(screen.getByText(content).tagName).toBe("P");
    expect(document.querySelector("img[src=x]")).toBeNull();
  });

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

  describe("목록을 불러오는 중에 등록한 댓글", () => {
    it.each([
      { scenario: "등록 전에 조회한 목록이 늦게 와도 사라지지 않는다", listed: [1] },
      { scenario: "등록 뒤에 조회한 목록이 와도 두 번 보이지 않는다", listed: [2, 1] },
    ])("$scenario", async ({ listed }) => {
      const all = [createComment(1, "첫 댓글"), createComment(2, "새 댓글")];
      const list = createDeferred<unknown>();
      fetchMock.mockReturnValueOnce(list.promise);
      fetchMock.mockResolvedValueOnce(respond({ comment: all[1] }));
      render(<Comments postSlug={POST_SLUG} />);

      fillCreateForm("새 댓글");
      fireEvent.click(screen.getByRole("button", { name: "댓글 작성" }));
      await screen.findByRole("heading", { name: "댓글 (1)" });
      await act(async () =>
        list.resolve(respond({ comments: listed.map((id) => all[id - 1]) })),
      );

      expect(screen.getByRole("heading", { name: "댓글 (2)" })).toBeTruthy();
      expect(screen.getAllByText("새 댓글", { selector: "p" })).toHaveLength(1);
    });

    it("등록 응답보다 목록이 먼저 와도 두 번 보이지 않는다", async () => {
      const created = createComment(2, "새 댓글");
      const list = createDeferred<unknown>();
      const create = createDeferred<unknown>();
      fetchMock.mockReturnValueOnce(list.promise).mockReturnValueOnce(create.promise);
      render(<Comments postSlug={POST_SLUG} />);

      fillCreateForm("새 댓글");
      fireEvent.click(screen.getByRole("button", { name: "댓글 작성" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      await act(async () => list.resolve(respond({ comments: [created] })));
      await act(async () => create.resolve(respond({ comment: created })));

      expect(screen.getByRole("heading", { name: "댓글 (1)" })).toBeTruthy();
    });
  });

  describe("수정하거나 삭제하는 사이에 고른 다른 댓글", () => {
    it("앞 댓글의 수정이 끝나도 다른 댓글의 수정 폼을 닫지 않는다", async () => {
      await renderWithComments(createComment(1, "첫 댓글"), createComment(2, "둘째 댓글"));
      const update = createDeferred<unknown>();
      fetchMock.mockReturnValueOnce(update.promise);

      clickCommentAction("첫 댓글", "댓글 수정");
      fireEvent.change(screen.getByLabelText("비밀번호 확인"), { target: { value: "1234" } });
      fireEvent.click(screen.getByRole("button", { name: "수정" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

      clickCommentAction("둘째 댓글", "댓글 수정");
      await act(async () =>
        update.resolve(respond({ comment: createComment(1, "고친 첫 댓글") })),
      );

      expect(screen.getByText("고친 첫 댓글")).toBeTruthy();
      expect(screen.getByRole("button", { name: "수정" })).toBeTruthy();
      expect(contentBox().value).toBe("둘째 댓글");
    });

    it("앞 댓글의 삭제가 끝나도 다른 댓글의 삭제 확인 창을 닫지 않는다", async () => {
      await renderWithComments(createComment(1, "첫 댓글"), createComment(2, "둘째 댓글"));
      const deletion = createDeferred<unknown>();
      fetchMock.mockReturnValueOnce(deletion.promise);

      clickCommentAction("첫 댓글", "댓글 삭제");
      fireEvent.change(await screen.findByPlaceholderText("비밀번호 입력"), {
        target: { value: "1234" },
      });
      fireEvent.click(screen.getByRole("button", { name: "삭제" }));
      fireEvent.keyDown(screen.getByRole("alertdialog"), { key: "Escape" });
      await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

      clickCommentAction("둘째 댓글", "댓글 삭제");
      await screen.findByRole("alertdialog");
      await act(async () => deletion.resolve(respond({ success: true })));

      expect(screen.queryByText("첫 댓글")).toBeNull();
      expect(screen.getByRole("alertdialog")).toBeTruthy();
    });

    it("수정하던 댓글을 삭제하면 수정 폼을 닫는다", async () => {
      await renderWithComments(createComment(1, "첫 댓글"));
      fetchMock.mockResolvedValueOnce(respond({ success: true }));

      clickCommentAction("첫 댓글", "댓글 수정");
      clickCommentAction("첫 댓글", "댓글 삭제");
      const dialog = await screen.findByRole("alertdialog");
      fireEvent.change(within(dialog).getByPlaceholderText("비밀번호 입력"), {
        target: { value: "1234" },
      });
      fireEvent.click(within(dialog).getByRole("button", { name: "삭제" }));

      await screen.findByRole("heading", { name: "댓글 (0)", hidden: true });
      expect(screen.queryByText("수정 중:", { exact: false })).toBeNull();
    });
  });
});
