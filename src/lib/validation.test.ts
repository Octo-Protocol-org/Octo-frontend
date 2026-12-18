import { describe, expect, it } from "vitest";
import { isValidEmail, normalizeEmail } from "./validation";

describe("isValidEmail", () => {
  it.each([
    ["user@example.com"],
    ["first.last+tag@sub.example.co.uk"],
    ["a_b-c@example.io"],
    ["a@b.co"],
    ["  user@example.com  "],
    ["\tuser@example.com\n"],
    ["用户@例子.广告"],
    ["josé@münchen.de"],
    ["😀@example.com"],
  ])("accepts %j", (input) => {
    expect(isValidEmail(input)).toBe(true);
  });

  it.each([
    ["", "empty"],
    ["   ", "whitespace only"],
    ["a@b", "no dot in domain"],
    ["user@localhost", "no dot in domain"],
    ["@example.com", "missing local part"],
    ["user@", "missing domain"],
    ["user@.com", "empty domain label"],
    ["user@example.", "empty TLD"],
    ["user name@example.com", "inner space"],
    ["user@exa mple.com", "inner space in domain"],
    ["a\u00A0b@example.com", "non-breaking space"],
    ["user@@example.com", "double @"],
    ["user@example@com", "multiple @"],
    ["admin\u200B@example.com", "zero-width space"],
    ["user@exa\u200Dmple.com", "zero-width joiner"],
    ["a\u202Eb@example.com", "bidi override"],
    ["x\u0000@example.com", "NUL control character"],
  ])("rejects %j (%s)", (input) => {
    expect(isValidEmail(input)).toBe(false);
  });

  it("rejects non-string input", () => {
    expect(isValidEmail(undefined as unknown as string)).toBe(false);
    expect(isValidEmail(42 as unknown as string)).toBe(false);
  });
});

describe("normalizeEmail", () => {
  it.each([
    ["  user@example.com  ", "user@example.com"],
    ["\n\tuser@example.com", "user@example.com"],
    ["User@Example.COM", "User@Example.COM"],
    ["  José@Example.com ", "José@Example.com"],
    ["", ""],
  ])("normalizes %j to %j without changing case", (input, expected) => {
    expect(normalizeEmail(input)).toBe(expected);
  });
});
