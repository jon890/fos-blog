// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Avatar } from "./Avatar";

afterEach(cleanup);

describe("Avatar", () => {
  it.each([
    { nickname: "😀둘리", initial: "😀" },
    { nickname: " dooly", initial: "D" },
    { nickname: "둘리", initial: "둘" },
    { nickname: " ", initial: "?" },
  ])("닉네임 '$nickname' 의 첫 글자를 깨뜨리지 않고 표시한다", ({ nickname, initial }) => {
    render(<Avatar nickname={nickname} />);

    expect(screen.getByRole("img").textContent).toBe(initial);
  });
});
