import { describe, expect, it } from "vitest";
import { formatTokenDisplay, formatUtcDate } from "./formatters";

describe("formatters", () => {
  it("formats valid dates in UTC and returns empty string for invalid dates", () => {
    expect(formatUtcDate("2026-06-15T12:00:00Z")).toBe("Jun 15, 2026");
    expect(formatUtcDate("not-a-date")).toBe("");
  });

  it("formats finite token numbers and handles non-finite inputs", () => {
    expect(formatTokenDisplay(1234.5)).toBe("1,234.50");
    expect(formatTokenDisplay(Number.NaN)).toBe("0");
  });
});
