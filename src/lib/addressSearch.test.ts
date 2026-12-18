import { describe, expect, it } from "vitest";
import { filterAddressesByRef } from "./addressSearch";

const rows = [
  { id: "1", customer_ref: "Alice-001" },
  { id: "2", customer_ref: "bob-002" },
  { id: "3", customer_ref: null },
  { id: "4", customer_ref: "École Ünïcode" },
  { id: "5", customer_ref: "顧客-42" },
];

const ids = (list: typeof rows) => list.map((r) => r.id);

describe("filterAddressesByRef", () => {
  it.each([[""], ["   "], ["\t\n"]])("returns the same array for blank query %j", (query) => {
    expect(filterAddressesByRef(rows, query)).toBe(rows);
  });

  it.each<[string, string[]]>([
    ["alice", ["1"]],
    ["ALICE", ["1"]],
    ["  bob  ", ["2"]],
    ["-00", ["1", "2"]],
    ["0", ["1", "2"]],
    ["école", ["4"]],
    ["ÜNÏ", ["4"]],
    ["顧客", ["5"]],
    ["nomatch", []],
    ["null", []],
  ])("query %j matches ids %j", (query, expected) => {
    expect(ids(filterAddressesByRef(rows, query))).toEqual(expected);
  });

  it("never matches rows with a null customer_ref", () => {
    expect(ids(filterAddressesByRef(rows, "a"))).not.toContain("3");
  });

  it("treats regex metacharacters literally", () => {
    const special = [{ customer_ref: "a.*b" }, { customer_ref: "axxb" }];
    expect(filterAddressesByRef(special, ".*")).toEqual([{ customer_ref: "a.*b" }]);
  });

  it("returns an empty array for empty input", () => {
    expect(filterAddressesByRef([], "x")).toEqual([]);
  });
});
