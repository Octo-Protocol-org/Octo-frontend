import { describe, it, expect, vi, beforeEach } from "vitest";
import { listAuditLogsPage } from "./audit";
import { apiFetch } from "./api";

vi.mock("./api", () => ({ apiFetch: vi.fn() }));

const mockedFetch = vi.mocked(apiFetch);
// Arguments of the first apiFetch call; fails loudly if none was made.
const firstCall = () => mockedFetch.mock.calls[0] ?? expect.fail("apiFetch was not called");

describe("listAuditLogsPage", () => {
  beforeEach(() => {
    mockedFetch.mockResolvedValue({ data: [], next_cursor: null });
  });

  it("requests the bare endpoint when no filters are given", async () => {
    await listAuditLogsPage("tok");
    expect(mockedFetch).toHaveBeenCalledWith("/v1/audit-logs", { token: "tok", signal: undefined });
  });

  it("maps every filter and page option onto the query string", async () => {
    await listAuditLogsPage("tok", { category: "security", search: "login", limit: 25, before: "cur_1" });
    const [path] = firstCall();
    const params = new URL(path, "http://x").searchParams;
    expect(Object.fromEntries(params)).toEqual({ category: "security", search: "login", limit: "25", before: "cur_1" });
  });

  it("omits the 'all' category and empty values", async () => {
    await listAuditLogsPage("tok", { category: "all", search: "", limit: 0, before: null });
    expect(firstCall()[0]).toBe("/v1/audit-logs");
  });

  it("encodes search text so it cannot add extra parameters", async () => {
    await listAuditLogsPage("tok", { search: "a&category=admin #x" });
    const params = new URL(firstCall()[0], "http://x").searchParams;
    expect(params.get("search")).toBe("a&category=admin #x");
    expect(params.has("category")).toBe(false);
  });

  it("forwards the abort signal", async () => {
    const controller = new AbortController();
    await listAuditLogsPage("tok", { signal: controller.signal });
    expect(firstCall()[1]).toMatchObject({ signal: controller.signal });
  });

  it("returns the paginated response untouched", async () => {
    const page = {
      data: [{ id: "1", action: "login", category: "auth", target: null, ip_address: "1.2.3.4", created_at: "2026-01-01T00:00:00Z" }],
      next_cursor: "next",
    };
    mockedFetch.mockResolvedValueOnce(page);
    await expect(listAuditLogsPage("tok")).resolves.toEqual(page);
  });
});
