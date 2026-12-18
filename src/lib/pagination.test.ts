import { describe, expect, it } from "vitest";
import { pageQuery, type PageOpts } from "./pagination";

describe("pageQuery", () => {
  it.each<[string, PageOpts | undefined, string]>([
    ["no options", undefined, ""],
    ["empty options", {}, ""],
    ["limit only", { limit: 50 }, "?limit=50"],
    ["limit of 1", { limit: 1 }, "?limit=1"],
    ["zero limit is omitted", { limit: 0 }, ""],
    ["NaN limit is omitted", { limit: Number.NaN }, ""],
    ["null cursor is omitted", { before: null }, ""],
    ["empty cursor is omitted", { before: "" }, ""],
    ["cursor only", { before: "abc123" }, "?before=abc123"],
    ["limit and cursor", { limit: 10, before: "abc" }, "?limit=10&before=abc"],
    ["reserved characters are encoded", { before: "a b&c=d?e#f/g" }, "?before=a+b%26c%3Dd%3Fe%23f%2Fg"],
    ["unicode cursor is percent-encoded", { before: "é😀" }, "?before=%C3%A9%F0%9F%98%80"],
  ])("%s", (_label, opts, expected) => {
    expect(pageQuery(opts)).toBe(expected);
  });

  it("cannot be used to smuggle extra query parameters through the cursor", () => {
    const params = new URLSearchParams(pageQuery({ before: "x&limit=100000" }).slice(1));
    expect(params.getAll("limit")).toEqual([]);
    expect(params.get("before")).toBe("x&limit=100000");
  });

  it("ignores the abort signal when building the query", () => {
    expect(pageQuery({ limit: 5, signal: new AbortController().signal })).toBe("?limit=5");
  });
});
