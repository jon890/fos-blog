// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { CodeCard } from "./CodeCard";

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("navigator", {
    ...navigator,
    clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("CodeCard", () => {
  it("다시 복사하면 복사됨 표시가 마지막 복사부터 2초 동안 남는다", async () => {
    render(<CodeCard rawCode="const a = 1;">코드</CodeCard>);
    const copy = async () => {
      await act(async () => {
        fireEvent.click(screen.getByRole("button"));
      });
    };

    await copy();
    act(() => vi.advanceTimersByTime(1500));
    await copy();
    act(() => vi.advanceTimersByTime(1500));
    expect(screen.queryByLabelText("복사됨")).not.toBeNull();

    act(() => vi.advanceTimersByTime(500));
    expect(screen.queryByLabelText("코드 복사")).not.toBeNull();
  });
});
