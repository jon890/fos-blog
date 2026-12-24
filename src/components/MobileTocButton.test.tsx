// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MobileTocButton } from "./MobileTocButton";

afterEach(() => {
  cleanup();
});

const TOC = [
  { level: 2, text: "하나", slug: "one" },
  { level: 3, text: "둘", slug: "two" },
];

async function openByKeyboard() {
  const user = userEvent.setup();
  render(
    <>
      <MobileTocButton toc={TOC} />
      <a href="/next">다음 글</a>
    </>,
  );
  await user.tab();
  await user.keyboard("{Enter}");
  return user;
}

describe("MobileTocButton", () => {
  it("열면 목차 첫 항목으로 포커스를 옮기고 Tab 을 목차 안에서 돌린다", async () => {
    const user = await openByKeyboard();
    const [first, last] = screen.getByRole("dialog").querySelectorAll("a");

    expect(document.activeElement).toBe(first);
    await user.tab();
    expect(document.activeElement).toBe(last);
    await user.tab();
    expect(document.activeElement).toBe(first);
  });

  it("ESC로 닫으면 목차 버튼으로 포커스를 되돌린다", async () => {
    const user = await openByKeyboard();
    await user.tab();
    await user.keyboard("{Escape}");

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText("목차 열기"));
  });

  it("항목을 고르면 닫히고, 제목에서 이어 읽도록 포커스를 버튼으로 되돌리지 않는다", async () => {
    const user = await openByKeyboard();
    await user.click(screen.getByRole("link", { name: /하나/ }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).not.toBe(screen.getByLabelText("목차 열기"));
  });
});
