import { describe, expect, it } from "vitest";
import {
  COPY_FEEDBACK_MS,
  DEBOUNCE_SEARCH_MS,
  MIN_LOADING_MS,
  TOAST_DURATION_MS,
} from "./timing";

describe("timing constants", () => {
  it("exports positive millisecond timing constants", () => {
    expect(MIN_LOADING_MS).toBe(300);
    expect(TOAST_DURATION_MS).toBe(4_000);
    expect(DEBOUNCE_SEARCH_MS).toBe(200);
    expect(COPY_FEEDBACK_MS).toBe(2_000);
  });
});
