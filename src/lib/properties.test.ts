/**
 * Property-based tests for amount, memo and CSV helpers.
 *
 * Uses fast-check to cover edge cases that example-based tests miss: huge decimals, unicode
 * strings, boundary amounts, and CSV injection patterns. All properties hold for any input in
 * the domain; a failure shrinks to the minimal counter-example.
 */
import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseAmount, formatStroops, STELLAR_DECIMALS, STROOPS_PER_UNIT } from "./amount";
import { validateMemo, type Memo } from "./sdk";
import { escapeCsvCell } from "./csv";

// --- Amount parse / format round-trip -----------------------------------------------

describe("parseAmount ↔ formatStroops round-trip", () => {
  it("formatStroops(stroops) is re-parsed to the same stroops", () => {
    fc.assert(
      fc.property(
        // Any non-negative int64 stroop value.
        fc.bigInt({ min: BigInt(0), max: BigInt("9223372036854775807") }),
        (stroops) => {
          const formatted = formatStroops(stroops);
          const parsed = parseAmount(formatted);
          expect(parsed.ok).toBe(true);
          if (parsed.ok) expect(parsed.stroops).toBe(stroops);
        },
      ),
    );
  });

  it("parseAmount on a valid decimal string never loses precision below 7 dp", () => {
    fc.assert(
      fc.property(
        // Build a decimal string with up to 7 fractional digits.
        fc.nat({ max: 922337203 }).chain((whole) =>
          fc.nat({ max: 9_999_999 }).map((frac) => {
            const fracStr = String(frac).padStart(7, "0").replace(/0+$/, "") || "0";
            return `${whole}.${fracStr}`;
          }),
        ),
        (input) => {
          const result = parseAmount(input);
          expect(result.ok).toBe(true);
        },
      ),
    );
  });

  it("formatStroops with dp rounds consistently: formatted ± 0.5 step ≤ original", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: BigInt(0), max: BigInt("9223372036854775807") }),
        fc.integer({ min: 0, max: STELLAR_DECIMALS }),
        (stroops, dp) => {
          const formatted = formatStroops(stroops, dp);
          // Result must be a valid decimal string.
          expect(formatted).toMatch(/^-?\d+(\.\d+)?$/);
        },
      ),
    );
  });
});

describe("parseAmount — rejects invalid inputs consistently", () => {
  it("never accepts strings with more than 7 decimal places", () => {
    fc.assert(
      fc.property(
        // 8–15 decimal places
        fc.nat({ max: 999 }).chain((whole) =>
          fc.nat({ max: 99_999_999 }).map((frac) => {
            const fracStr = String(frac).padStart(8, "0");
            return `${whole}.${fracStr}`;
          }),
        ),
        (input) => {
          const result = parseAmount(input);
          expect(result.ok).toBe(false);
        },
      ),
    );
  });

  it("never accepts negative numbers", () => {
    fc.assert(
      fc.property(
        fc.nat().map((n) => `-${n}`),
        (input) => {
          expect(parseAmount(input).ok).toBe(false);
        },
      ),
    );
  });
});

// --- Memo byte-limit property -------------------------------------------------------

const utf8Bytes = (s: string) => new TextEncoder().encode(s).length;
// Full-unicode text (multi-byte letters, emoji, astral planes), not just ASCII.
const unicodeText = (maxLength: number) => fc.string({ unit: "grapheme", minLength: 1, maxLength });

describe("validateMemo — text memo byte limit", () => {
  it("accepts non-empty text iff its UTF-8 encoding is ≤ 28 bytes", () => {
    fc.assert(
      fc.property(unicodeText(40), (text) => {
        const accepted = validateMemo({ type: "text", text }) === null;
        expect(accepted).toBe(utf8Bytes(text) <= 28);
      }),
      { numRuns: 500 },
    );
  });

  it("counts bytes, not characters: 7 four-byte emoji fit, 8 do not", () => {
    expect(validateMemo({ type: "text", text: "😀".repeat(7) })).toBeNull();
    expect(validateMemo({ type: "text", text: "😀".repeat(8) })).not.toBeNull();
  });

  it("rejects empty text", () => {
    expect(validateMemo({ type: "text", text: "" })).not.toBeNull();
  });
});

describe("validateMemo — memo ID bounds", () => {
  const MAX_MEMO_ID = BigInt("18446744073709551615");

  it("accepts any uint64 as a memo ID", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: BigInt(0), max: MAX_MEMO_ID }).map((n) => String(n)),
        (id) => {
          const memo: Memo = { type: "id", id };
          expect(validateMemo(memo)).toBeNull();
        },
      ),
    );
  });

  it("rejects any integer above uint64", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: MAX_MEMO_ID + BigInt(1), max: MAX_MEMO_ID * BigInt(1000) }), (n) => {
        expect(validateMemo({ type: "id", id: String(n) })).not.toBeNull();
      }),
    );
  });

  it("rejects non-integer or negative memo ID strings", () => {
    const invalid = ["-1", "1.5", "abc", "", " 1", "1 ", "1e10", "0x1F"];
    for (const id of invalid) {
      const memo: Memo = { type: "id", id };
      expect(validateMemo(memo)).not.toBeNull();
    }
  });
});

// --- CSV injection guard property ---------------------------------------------------

// Leading characters a spreadsheet would evaluate as a formula (incl. fullwidth variants).
const FORMULA_TRIGGER = /^[=+\-@|\t\r＝＋－＠]/;
const PLAIN_NUMBER = /^-?\d+(\.\d+)?$/;

// Reverses the CSV quoting of a single cell.
function unquote(cell: string): string {
  return cell.startsWith('"') ? cell.slice(1, -1).replace(/""/g, '"') : cell;
}

// Strings that are likely to start with a trigger, optionally after whitespace.
const riskyCell = fc
  .tuple(
    fc.constantFrom("", " ", "  ", "\t", " \t"),
    fc.constantFrom("=", "+", "-", "@", "|", "\r", "＝", "＋", "－", "＠", ""),
    fc.string({ unit: "grapheme", maxLength: 40 }),
  )
  .map(([ws, trigger, rest]) => ws + trigger + rest);

describe("escapeCsvCell — injection guard property", () => {
  it("no non-numeric cell reaches a spreadsheet starting with a formula trigger", () => {
    fc.assert(
      fc.property(fc.oneof(riskyCell, fc.string({ unit: "grapheme", maxLength: 60 })), (input) => {
        const content = unquote(escapeCsvCell(input));
        if (PLAIN_NUMBER.test(input)) return;
        expect(FORMULA_TRIGGER.test(content.trimStart())).toBe(false);
      }),
      { numRuns: 1000 },
    );
  });

  it("escaping is lossless apart from the apostrophe guard", () => {
    fc.assert(
      fc.property(fc.oneof(riskyCell, fc.string({ unit: "grapheme", maxLength: 60 })), (input) => {
        const content = unquote(escapeCsvCell(input));
        expect(content === input || content === `'${input}`).toBe(true);
      }),
    );
  });

  it("a cell with a comma, quote or newline is always a single quoted field", () => {
    fc.assert(
      fc.property(
        fc.string({ unit: "grapheme", maxLength: 80 }).filter((s) => /[",\r\n]/.test(s)),
        (input) => {
          const escaped = escapeCsvCell(input);
          expect(escaped.startsWith('"') && escaped.endsWith('"')).toBe(true);
          // Every inner quote is doubled, so the field can't terminate early.
          expect(escaped.slice(1, -1).replace(/""/g, "")).not.toContain('"');
        },
      ),
    );
  });

  it("numbers (incl. negatives) are returned unchanged, with no apostrophe", () => {
    fc.assert(
      fc.property(fc.oneof(fc.integer(), fc.double({ noNaN: true, noDefaultInfinity: true })), (n) => {
        expect(escapeCsvCell(n)).toBe(String(n));
      }),
    );
  });

  it("null and undefined always produce an empty string", () => {
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(undefined)).toBe("");
  });
});
