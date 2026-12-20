/**
 * Property-based tests (fast-check) for amount, memo, and CSV helpers.
 *
 * These tests describe invariants that must hold for all inputs, not just the hand-picked
 * examples in the unit tests. Fast-check shrinks failures to minimal counter-examples.
 */

import { describe, it, expect } from "vitest";
import * as fc from "fast-check";
import { parseAmount, formatStroops, validateFlexibleAmount, sumStroops, STROOPS_PER_UNIT, STELLAR_DECIMALS } from "./amount";
import { escapeCsvCell, buildCsvParts, buildCsv } from "./csv";
import { usdAmountToStroops } from "./payment-links";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Build a valid decimal string with up to 7 fractional digits. */
const validDecimalString = fc
  .tuple(
    fc.bigInt({ min: 0n, max: 922337203685n }), // whole part (stays below int64/10^7)
    fc.integer({ min: 0, max: 9_999_999 }),     // fractional part as integer 0–9999999
    fc.integer({ min: 0, max: 7 }),              // digits to emit for the fraction (0 = no dot)
  )
  .map(([whole, frac, dp]) => {
    if (dp === 0) return whole.toString();
    return `${whole}.${frac.toString().padStart(dp, "0").slice(0, dp)}`;
  });

// ---------------------------------------------------------------------------
// parseAmount / formatStroops round-trip
// ---------------------------------------------------------------------------

describe("parseAmount ↔ formatStroops round-trip (property)", () => {
  it("formatStroops(parseAmount(s).stroops) re-parses to the same stroops", () => {
    fc.assert(
      fc.property(validDecimalString, (s) => {
        const parsed = parseAmount(s);
        if (!parsed.ok) return; // only test valid decimals
        const formatted = formatStroops(parsed.stroops);
        const reparsed = parseAmount(formatted);
        expect(reparsed.ok).toBe(true);
        if (reparsed.ok) {
          expect(reparsed.stroops).toBe(parsed.stroops);
        }
      }),
    );
  });

  it("parseAmount never returns ok:true for strings with more than 7 decimal places", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000_000 }),
        fc.integer({ min: 1, max: 99_999_999 }), // at least 8 digits needed below
        (whole, frac) => {
          const fracStr = frac.toString().padStart(8, "0"); // force 8+ digits
          const result = parseAmount(`${whole}.${fracStr}`);
          expect(result.ok).toBe(false);
        },
      ),
    );
  });

  it("parseAmount rejects negative strings", () => {
    fc.assert(
      fc.property(fc.float({ min: Math.fround(0.01), max: Math.fround(1_000_000), noNaN: true }), (n) => {
        const result = parseAmount(`-${n.toFixed(2)}`);
        expect(result.ok).toBe(false);
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// formatStroops
// ---------------------------------------------------------------------------

describe("formatStroops (property)", () => {
  it("produces a string that parses back to the same integer via BigInt", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: -(BigInt(Number.MAX_SAFE_INTEGER)), max: BigInt(Number.MAX_SAFE_INTEGER) }),
        (stroops) => {
          const formatted = formatStroops(stroops);
          // Must be a syntactically valid decimal
          expect(formatted).toMatch(/^-?\d+(\.\d+)?$/);
          // Re-parse; both whole and fractional parts together must recover the original stroop count
          const reparsed = parseAmount(formatted.replace(/^-/, "")); // parseAmount rejects negatives
          if (stroops >= 0n) {
            expect(reparsed.ok).toBe(true);
            if (reparsed.ok) expect(reparsed.stroops).toBe(stroops);
          }
        },
      ),
    );
  });

  it("formatStroops(n) has at most 7 decimal digits", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        (stroops) => {
          const formatted = formatStroops(stroops);
          const dot = formatted.indexOf(".");
          if (dot === -1) return; // no fractional part is fine
          const decimals = formatted.length - dot - 1;
          expect(decimals).toBeLessThanOrEqual(STELLAR_DECIMALS);
        },
      ),
    );
  });

  it("formatStroops is consistent for number and bigint inputs", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: Number.MAX_SAFE_INTEGER }),
        (n) => {
          expect(formatStroops(n)).toBe(formatStroops(BigInt(n)));
        },
      ),
    );
  });
});

// ---------------------------------------------------------------------------
// sumStroops
// ---------------------------------------------------------------------------

describe("sumStroops (property)", () => {
  it("matches manual BigInt addition for any list of integers", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: -1_000_000, max: 1_000_000 }), { maxLength: 50 }),
        (values) => {
          const expected = values.reduce((acc, v) => acc + BigInt(v), 0n);
          expect(sumStroops(values)).toBe(expected);
        },
      ),
    );
  });

  it("is commutative: order does not change the sum", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 1_000_000 }), { minLength: 2, maxLength: 20 }),
        (values) => {
          const reversed = [...values].reverse();
          expect(sumStroops(values)).toBe(sumStroops(reversed));
        },
      ),
    );
  });
});

// ---------------------------------------------------------------------------
// validateFlexibleAmount
// ---------------------------------------------------------------------------

describe("validateFlexibleAmount (property)", () => {
  it("returns null exactly when stroops is in [min, max]", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 10_000 }),      // min
        fc.integer({ min: 0, max: 10_000 }),      // delta to max
        fc.integer({ min: -1_000, max: 20_000 }), // stroops under test
        (min, delta, stroops) => {
          const max = min + delta;
          const error = validateFlexibleAmount(stroops, min, max);
          if (stroops >= min && stroops <= max) {
            expect(error).toBeNull();
          } else {
            expect(typeof error).toBe("string");
          }
        },
      ),
    );
  });

  it("returns null when max is null and stroops >= min", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 1_000_000 }),
        fc.integer({ min: 0, max: 1_000_000 }),
        (min, extra) => {
          const stroops = min + extra;
          const error = validateFlexibleAmount(stroops, min, null);
          expect(error).toBeNull();
        },
      ),
    );
  });

  it("always returns a non-null message when stroops < min", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 1_000_000 }),
        fc.integer({ min: 1, max: 1_000_000 }),
        (min, over) => {
          const stroops = min - over; // always below min
          const error = validateFlexibleAmount(stroops, min, null);
          expect(typeof error).toBe("string");
        },
      ),
    );
  });
});

// ---------------------------------------------------------------------------
// usdAmountToStroops
// ---------------------------------------------------------------------------

describe("usdAmountToStroops (property)", () => {
  it("scales correctly: usdAmountToStroops(s) = parseAmount(s).stroops for positive amounts", () => {
    fc.assert(
      fc.property(validDecimalString, (s) => {
        const result = usdAmountToStroops(s);
        const parsed = parseAmount(s);
        if (!parsed.ok || parsed.stroops <= 0n || parsed.stroops > BigInt(Number.MAX_SAFE_INTEGER)) {
          expect(result).toBeNull();
          return;
        }
        expect(result).toBe(Number(parsed.stroops));
      }),
    );
  });

  it("returns null for every empty or whitespace-only string", () => {
    fc.assert(
      fc.property(
        fc.stringMatching(/^\s*$/),
        (s) => {
          expect(usdAmountToStroops(s)).toBeNull();
        },
      ),
    );
  });
});

// ---------------------------------------------------------------------------
// escapeCsvCell (CSV injection neutralisation)
// ---------------------------------------------------------------------------

/** Characters that spreadsheet apps evaluate as a formula opener. */
const FORMULA_STARTERS = ["=", "+", "-", "@", "|", "\t", "\r", "＝", "＋", "－", "＠"];

describe("escapeCsvCell (property)", () => {
  it("never lets a plain-text cell start with a formula-leading character after escaping", () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const cell = escapeCsvCell(s);
        // After escaping, the first character must not be a formula opener
        // unless the cell is empty or is a quoted string.
        if (cell === "") return;
        if (cell.startsWith('"')) return; // quoted cells are fine
        expect(FORMULA_STARTERS.some((c) => cell.startsWith(c))).toBe(false);
      }),
    );
  });

  it("produces a cell with no unescaped double-quotes outside of wrapping quotes", () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const cell = escapeCsvCell(s);
        if (cell.startsWith('"') && cell.endsWith('"')) {
          // Inside a quoted field, every " must appear as ""
          const inner = cell.slice(1, -1);
          // No single " should remain (they should all be doubled)
          expect(inner.replace(/""/g, "")).not.toContain('"');
        }
      }),
    );
  });

  it("is idempotent for plain numbers", () => {
    fc.assert(
      fc.property(fc.integer(), (n) => {
        expect(escapeCsvCell(n)).toBe(String(n));
      }),
    );
  });

  it("renders null and undefined as empty string", () => {
    expect(escapeCsvCell(null)).toBe("");
    expect(escapeCsvCell(undefined)).toBe("");
  });

  it("encoded output never contains a bare CR or LF outside of quotes", () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        const cell = escapeCsvCell(s);
        if (!cell.startsWith('"')) {
          // Unquoted cell must not contain newline chars
          expect(cell).not.toMatch(/[\r\n]/);
        }
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// buildCsvParts / buildCsv consistency
// ---------------------------------------------------------------------------

describe("buildCsvParts ↔ buildCsv (property)", () => {
  const rowArb = fc.record({
    name: fc.string({ maxLength: 40 }),
    amount: fc.integer({ min: 0, max: 1_000_000 }),
    memo: fc.option(fc.string({ maxLength: 80 }), { nil: null }),
  });

  const cols = [
    { header: "Name", value: (r: { name: string; amount: number; memo: string | null }) => r.name },
    { header: "Amount", value: (r: { name: string; amount: number; memo: string | null }) => r.amount },
    { header: "Memo", value: (r: { name: string; amount: number; memo: string | null }) => r.memo },
  ];

  it("buildCsvParts joined with CRLF + trailing CRLF equals buildCsv", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { maxLength: 20 }), (rows) => {
        const parts = buildCsvParts(rows, cols);
        const fromParts = parts.join("\r\n") + "\r\n";
        const fromBuild = buildCsv(rows, cols);
        expect(fromParts).toBe(fromBuild);
      }),
    );
  });

  it("every row in buildCsvParts has the same column count as the header", () => {
    fc.assert(
      fc.property(fc.array(rowArb, { minLength: 1, maxLength: 20 }), (rows) => {
        const parts = buildCsvParts(rows, cols);
        const headerCols = parts[0]?.split(",").length ?? 0;
        for (const row of parts.slice(1)) {
          // A naive split on comma won't work for quoted commas, but all parts here
          // come from the same column count so the number of commas (outside quotes)
          // should be consistent. We check by counting top-level commas.
          let depth = 0;
          let commas = 0;
          for (const ch of row) {
            if (ch === '"') depth = depth === 0 ? 1 : 0;
            else if (ch === "," && depth === 0) commas++;
          }
          expect(commas + 1).toBe(headerCols);
        }
      }),
    );
  });
});

// ---------------------------------------------------------------------------
// Memo field safety (CSV injection via payer-supplied strings)
// ---------------------------------------------------------------------------

describe("memo field CSV injection (property)", () => {
  it("any string passed as a memo cell is safe to include in a spreadsheet", () => {
    fc.assert(
      fc.property(fc.string(), (memo) => {
        const cell = escapeCsvCell(memo);
        // After escaping: either empty, quoted (guaranteed safe), or starts with a safe char
        if (cell === "") return;
        if (cell.startsWith('"')) {
          // Verify the closing quote is present
          expect(cell.endsWith('"')).toBe(true);
          return;
        }
        // Unquoted cell must not start with a formula-leading character
        const trimmedMemo = memo.trimStart();
        const dangerousStart = FORMULA_STARTERS.some((c) => trimmedMemo.startsWith(c));
        if (dangerousStart) {
          // escapeCsvCell must have prepended an apostrophe
          expect(cell.startsWith("'")).toBe(true);
        }
      }),
    );
  });
});
