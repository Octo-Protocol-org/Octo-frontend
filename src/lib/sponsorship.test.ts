// #884: request shapes and stroop formatting for the gas sponsorship API module.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./api";
import {
  getSponsorshipConfig,
  listSponsoredTransactions,
  stroopsToXlm,
  updateSponsorshipConfig,
} from "./sponsorship";
import { asAuthToken, asWalletId, toStroops, type Stroops } from "./brands";

// Mock only the network boundary; keep the real tagged `path` helper so encoded paths are asserted.
vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  apiFetch: vi.fn(),
}));

const calls = apiFetch as unknown as ReturnType<typeof vi.fn>;
const TOKEN = asAuthToken("auth-token");
const WALLET = asWalletId("wallet-1");
const INT64_MAX = "9223372036854775807";

function recorded() {
  return calls.mock.calls.map((call: unknown[]) => ({
    path: call[0] as string,
    init: (call[1] ?? {}) as Record<string, unknown>,
  }));
}

beforeEach(() => {
  calls.mockReset();
  calls.mockResolvedValue({});
});

describe("sponsorship request shapes", () => {
  it("reads the wallet config with the auth token", async () => {
    await getSponsorshipConfig(TOKEN, WALLET);
    expect(recorded()).toEqual([
      { path: "/v1/wallets/wallet-1/sponsorship", init: { token: TOKEN, signal: undefined } },
    ]);
  });

  it("forwards an abort signal to the config read", async () => {
    const controller = new AbortController();
    await getSponsorshipConfig(TOKEN, WALLET, { signal: controller.signal });
    expect(recorded()[0]!.init.signal).toBe(controller.signal);
  });

  it("PUTs the payload verbatim to the same endpoint", async () => {
    const payload = {
      enabled: true,
      per_tx_fee_cap_stroops: toStroops("100000"),
      daily_budget_stroops: null,
    };
    await updateSponsorshipConfig(TOKEN, WALLET, payload);
    const call = recorded()[0]!;
    expect(call.path).toBe("/v1/wallets/wallet-1/sponsorship");
    expect(call.init.method).toBe("PUT");
    expect(call.init.token).toBe(TOKEN);
    expect(JSON.parse(call.init.body as string)).toEqual(payload);
  });

  it("encodes wallet ids so path traversal cannot re-target the endpoint", async () => {
    await getSponsorshipConfig(TOKEN, asWalletId("../admin"));
    expect(recorded()[0]!.path).toBe("/v1/wallets/..%2Fadmin/sponsorship");
  });

  it("lists sponsored transactions with the default page size", async () => {
    await listSponsoredTransactions(TOKEN, WALLET);
    expect(recorded()[0]!.path).toBe("/v1/wallets/wallet-1/sponsored-transactions?limit=50");
  });

  it("lists the next page with an explicit limit and cursor", async () => {
    await listSponsoredTransactions(TOKEN, WALLET, { limit: 10, before: "cur" });
    expect(recorded()[0]!.path).toBe(
      "/v1/wallets/wallet-1/sponsored-transactions?limit=10&before=cur",
    );
  });

  it("returns exactly what the API resolves to", async () => {
    calls.mockResolvedValueOnce({ enabled: false });
    await expect(getSponsorshipConfig(TOKEN, WALLET)).resolves.toEqual({ enabled: false });
  });
});

describe("stroopsToXlm edge values", () => {
  it("formats zero and unit amounts", () => {
    expect(stroopsToXlm(toStroops("0"))).toBe("0 XLM");
    expect(stroopsToXlm(10_000_000)).toBe("1 XLM");
  });

  it("keeps int64-max stroops exact as a decimal string", () => {
    expect(stroopsToXlm(toStroops(INT64_MAX))).toBe("922337203685.4775807 XLM");
  });

  it("accepts bigint inputs without float drift", () => {
    expect(stroopsToXlm(BigInt(INT64_MAX))).toBe("922337203685.4775807 XLM");
  });

  it("rejects malformed stroop values instead of guessing", () => {
    expect(() => stroopsToXlm("12.5" as Stroops)).toThrow();
    expect(() => stroopsToXlm("abc" as Stroops)).toThrow();
    expect(() => stroopsToXlm(NaN)).toThrow();
    expect(() => stroopsToXlm(1.5)).toThrow();
  });
});
