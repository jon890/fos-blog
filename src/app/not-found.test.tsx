// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { TOPICS } from "@/lib/category-meta";
import NotFound from "./not-found";

afterEach(cleanup);

const hrefOf = (name: string) => screen.getByRole("link", { name }).getAttribute("href");

describe("404 화면", () => {
  it("글 찾기 단추로 검색 창을 열고 닫으면 단추로 초점이 돌아온다", async () => {
    const user = userEvent.setup();
    render(<NotFound />);
    const button = screen.getByRole("button", { name: "글 찾기" });

    await user.click(button);
    expect(screen.getByPlaceholderText("게시글 검색...")).toBe(document.activeElement);
    await user.keyboard("{Escape}");

    expect(screen.queryByPlaceholderText("게시글 검색...")).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it("모든 주제로 가는 링크가 있고, 폴더가 없는 그 밖의 글은 주제 목록으로 보낸다", () => {
    render(<NotFound />);
    for (const [folder, topic] of Object.entries(TOPICS)) {
      expect(hrefOf(topic.name)).toBe(folder === "etc" ? "/categories" : `/category/${folder.toLowerCase()}`);
    }
  });

  it("자바스크립트가 없어도 쓸 수 있게 글 목록과 첫 화면으로 가는 링크를 둔다", () => {
    render(<NotFound />);
    expect(hrefOf("모든 글 보기")).toBe("/posts/latest");
    expect(hrefOf("첫 화면으로 가기")).toBe("/");
  });
});
