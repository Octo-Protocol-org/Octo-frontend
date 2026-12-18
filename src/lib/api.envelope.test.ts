// Node environment on purpose: msw/node intercepts Node's native fetch, not happy-dom's.
import { describe, expect, it } from "vitest";
import { http } from "msw";
import { apiFetch, ApiError } from "./api";
import { apiUrl, envelope, envelopeError, fixtures } from "@/test/mocks/handlers";
import { listWallets } from "./wallets";
import { server, useMswServer } from "@/test/mocks/server";

// Migrated from api.test.ts: envelope handling runs against real Responses served by MSW.
describe("apiFetch envelope (MSW)", () => {
  useMswServer();

  it("resolves with data on a standard 200 envelope", async () => {
    server.use(http.get(apiUrl("/test"), () => envelope({ id: "abc" })));
    const result = await apiFetch<{ id: string }>("/test");
    expect(result).toEqual({ id: "abc" });
  });

  it("throws ApiError with the server message on a 4xx error", async () => {
    server.use(http.get(apiUrl("/test"), () => envelopeError(404, "wallet not found")));
    const err = await apiFetch("/test").catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(404);
    expect((err as ApiError).message).toBe("wallet not found");
  });

  it("serves the shared default handlers through the real wallet client", async () => {
    await expect(listWallets("tok")).resolves.toEqual([fixtures.wallet]);
  });

  it("fails loudly on a request no handler covers instead of reaching the network", async () => {
    const err = await apiFetch("/unmocked", { retry: false }).catch((e: Error) => e);
    expect(String((err as Error).cause)).toMatch(/\[MSW\]/);
  });
});
