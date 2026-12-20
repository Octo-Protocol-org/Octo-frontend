import { beforeEach, describe, expect, it, vi } from "vitest";

// Mock only the transport; `path` stays real so URL encoding is exercised end to end.
vi.mock("./api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./api")>();
  return { ...actual, apiFetch: vi.fn() };
});

import { ApiError, apiFetch } from "./api";
import * as wallets from "./wallets";

const TOKEN = "tok_1";
const ID = "wallet_1";
const fetchMock = vi.mocked(apiFetch);

/** The [path, options] of the nth apiFetch call (default: last). */
function call(n = -1): [string, Record<string, unknown>] {
  const calls = fetchMock.mock.calls;
  const entry = calls[n < 0 ? calls.length + n : n];
  if (!entry) throw new Error("apiFetch was not called");
  return [entry[0], (entry[1] ?? {}) as Record<string, unknown>];
}

const page = <T>(data: T[], next_cursor: string | null = null) => ({ data, next_cursor });

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(page([]));
});

describe("wallet creation", () => {
  it("getWalletChallenge requests a challenge with the token", async () => {
    fetchMock.mockResolvedValue({ challenge: "c" });
    await expect(wallets.getWalletChallenge(TOKEN)).resolves.toEqual({ challenge: "c" });
    expect(call()).toEqual(["/v1/wallets/challenge", { token: TOKEN }]);
  });

  it("createWallet posts the public key, proof and nulls empty optionals", async () => {
    await wallets.createWallet(TOKEN, {
      publicKey: "GPUB",
      challenge: "ch",
      signature: "sig",
      label: "",
    });
    const [p, opts] = call();
    expect(p).toBe("/v1/wallets");
    expect(opts).toMatchObject({ method: "POST", token: TOKEN, timeoutMs: 30_000, headers: undefined });
    expect(JSON.parse(opts.body as string)).toEqual({
      public_key: "GPUB",
      challenge: "ch",
      signature: "sig",
      encrypted_backup: null,
      label: null,
      description: null,
    });
  });

  it("createWallet forwards the idempotency key and optional fields", async () => {
    await wallets.createWallet(TOKEN, {
      publicKey: "GPUB",
      challenge: "ch",
      signature: "sig",
      encryptedBackup: "blob",
      label: "Main",
      description: "desc",
      idempotencyKey: "idem-1",
    });
    const [, opts] = call();
    expect(opts.headers).toEqual({ "Idempotency-Key": "idem-1" });
    expect(JSON.parse(opts.body as string)).toMatchObject({
      encrypted_backup: "blob",
      label: "Main",
      description: "desc",
    });
  });

  it("createGasTank posts to the encoded wallet path", async () => {
    await wallets.createGasTank(TOKEN, "a/b");
    expect(call()).toEqual(["/v1/wallets/a%2Fb/gas-tank", { method: "POST", token: TOKEN }]);
  });
});

describe("wallet listing and pagination", () => {
  it("listWallets unwraps the paginated payload", async () => {
    fetchMock.mockResolvedValue(page([{ id: "w1" }], "cur"));
    await expect(wallets.listWallets(TOKEN)).resolves.toEqual([{ id: "w1" }]);
    expect(call()).toEqual(["/v1/wallets", { token: TOKEN }]);
  });

  it("listWalletsPage builds the cursor query and forwards the signal", async () => {
    const signal = new AbortController().signal;
    fetchMock.mockResolvedValue(page([{ id: "w2" }], "next"));
    await expect(
      wallets.listWalletsPage(TOKEN, { limit: 25, before: "c 1", signal }),
    ).resolves.toEqual(page([{ id: "w2" }], "next"));
    expect(call()).toEqual(["/v1/wallets?limit=25&before=c+1", { token: TOKEN, signal }]);
  });

  it("listAllWallets walks every cursor page in order", async () => {
    fetchMock
      .mockResolvedValueOnce(page([{ id: "a" }], "c1"))
      .mockResolvedValueOnce(page([{ id: "b" }], "c2"))
      .mockResolvedValueOnce(page([{ id: "c" }], null));
    await expect(wallets.listAllWallets(TOKEN)).resolves.toEqual([{ id: "a" }, { id: "b" }, { id: "c" }]);
    expect(fetchMock.mock.calls.map(([p]) => p)).toEqual([
      "/v1/wallets",
      "/v1/wallets?before=c1",
      "/v1/wallets?before=c2",
    ]);
  });

  it("listAllWallets stops when the server repeats a cursor", async () => {
    fetchMock.mockResolvedValue(page([{ id: "x" }], "same"));
    await expect(wallets.listAllWallets(TOKEN)).resolves.toHaveLength(2);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("single wallet reads", () => {
  it.each([
    ["getWallet", () => wallets.getWallet(TOKEN, "../x"), "/v1/wallets/..%2Fx"],
    ["getBalances", () => wallets.getBalances(TOKEN, ID), "/v1/wallets/wallet_1/balances"],
    ["getApiKey", () => wallets.getApiKey(TOKEN, ID), "/v1/wallets/wallet_1/api-key"],
  ] as const)("%s requests %s", async (_name, run, expected) => {
    await run();
    expect(call()[0]).toBe(expected);
    expect(call()[1]).toMatchObject({ token: TOKEN });
  });

  it("forwards a caller abort signal on reads", async () => {
    const signal = new AbortController().signal;
    await wallets.getWallet(TOKEN, ID, { signal });
    expect(call()[1]).toEqual({ token: TOKEN, signal });
  });

  it("generateApiKey posts to the api-key path", async () => {
    await wallets.generateApiKey(TOKEN, ID);
    expect(call()).toEqual(["/v1/wallets/wallet_1/api-key", { method: "POST", token: TOKEN }]);
  });
});

describe("addresses", () => {
  it("listRecentAddresses applies the default limit and unwraps data", async () => {
    fetchMock.mockResolvedValue(page([{ id: "a1" }]));
    await expect(wallets.listRecentAddresses(TOKEN, ID)).resolves.toEqual([{ id: "a1" }]);
    expect(call()[0]).toBe("/v1/wallets/wallet_1/addresses?limit=20");
  });

  it("listRecentAddresses honours a custom limit", async () => {
    await wallets.listRecentAddresses(TOKEN, ID, 5);
    expect(call()[0]).toBe("/v1/wallets/wallet_1/addresses?limit=5");
  });

  it("listAddresses and listAddressesPage hit the addresses endpoint", async () => {
    fetchMock.mockResolvedValue(page([{ id: "a" }], "n"));
    await expect(wallets.listAddresses(TOKEN, ID)).resolves.toEqual([{ id: "a" }]);
    expect(call()[0]).toBe("/v1/wallets/wallet_1/addresses");
    await wallets.listAddressesPage(TOKEN, ID, { before: "n" });
    expect(call()[0]).toBe("/v1/wallets/wallet_1/addresses?before=n");
  });

  it("createAddress sends the customer ref, or null when blank", async () => {
    await wallets.createAddress(TOKEN, ID, "cust-1");
    expect(JSON.parse(call()[1].body as string)).toEqual({ customer_ref: "cust-1" });
    await wallets.createAddress(TOKEN, ID, "");
    expect(JSON.parse(call()[1].body as string)).toEqual({ customer_ref: null });
    expect(call()[1].method).toBe("POST");
  });
});

describe("transactions", () => {
  it("listRecentTransactions uses RECENT_TRANSACTIONS_LIMIT by default", async () => {
    fetchMock.mockResolvedValue(page([{ id: "t1" }]));
    await expect(wallets.listRecentTransactions(TOKEN, ID)).resolves.toEqual([{ id: "t1" }]);
    expect(call()[0]).toBe(`/v1/wallets/wallet_1/transactions?limit=${wallets.RECENT_TRANSACTIONS_LIMIT}`);
  });

  it("listRecentTransactions accepts a numeric limit", async () => {
    await wallets.listRecentTransactions(TOKEN, ID, 3);
    expect(call()).toEqual(["/v1/wallets/wallet_1/transactions?limit=3", { token: TOKEN }]);
  });

  it("listRecentTransactions accepts request options in place of a limit", async () => {
    const signal = new AbortController().signal;
    await wallets.listRecentTransactions(TOKEN, ID, { signal });
    expect(call()).toEqual([
      `/v1/wallets/wallet_1/transactions?limit=${wallets.RECENT_TRANSACTIONS_LIMIT}`,
      { token: TOKEN, signal },
    ]);
  });

  it("listTransactionsPage keeps next_cursor and listTransactions unwraps", async () => {
    fetchMock.mockResolvedValue(page([{ id: "t" }], "more"));
    await expect(wallets.listTransactionsPage(TOKEN, ID, { limit: 2 })).resolves.toEqual(
      page([{ id: "t" }], "more"),
    );
    expect(call()[0]).toBe("/v1/wallets/wallet_1/transactions?limit=2");
    await expect(wallets.listTransactions(TOKEN, ID)).resolves.toEqual([{ id: "t" }]);
    expect(call()[0]).toBe("/v1/wallets/wallet_1/transactions");
  });
});

describe("withdrawal allowlist", () => {
  it("reads the config and the list", async () => {
    await wallets.getWhitelistConfig(TOKEN, ID);
    expect(call()).toEqual(["/v1/wallets/wallet_1/whitelist/config", { token: TOKEN }]);
    await wallets.listWhitelistedAddresses(TOKEN, ID);
    expect(call()).toEqual(["/v1/wallets/wallet_1/whitelist", { token: TOKEN }]);
  });

  it.each([true, false])("setWhitelistEnabled(%s) PUTs the flag", async (enabled) => {
    await wallets.setWhitelistEnabled(TOKEN, ID, enabled);
    const [p, opts] = call();
    expect(p).toBe("/v1/wallets/wallet_1/whitelist/config");
    expect(opts.method).toBe("PUT");
    expect(JSON.parse(opts.body as string)).toEqual({ enabled });
  });

  it("addWhitelistedAddress posts the address and nulls a blank label", async () => {
    await wallets.addWhitelistedAddress(TOKEN, ID, "GDEST");
    expect(JSON.parse(call()[1].body as string)).toEqual({ address: "GDEST", label: null });
    await wallets.addWhitelistedAddress(TOKEN, ID, "GDEST", "Treasury");
    expect(JSON.parse(call()[1].body as string)).toEqual({ address: "GDEST", label: "Treasury" });
  });

  it("removeWhitelistedAddress encodes both ids so an entry id cannot retarget the request", async () => {
    await wallets.removeWhitelistedAddress(TOKEN, ID, "../config");
    expect(call()).toEqual([
      "/v1/wallets/wallet_1/whitelist/..%2Fconfig",
      { method: "DELETE", token: TOKEN },
    ]);
  });
});

describe("error propagation", () => {
  it.each([
    ["listWallets", () => wallets.listWallets(TOKEN)],
    ["listRecentAddresses", () => wallets.listRecentAddresses(TOKEN, ID)],
    ["setWhitelistEnabled", () => wallets.setWhitelistEnabled(TOKEN, ID, true)],
  ] as const)("%s surfaces the ApiError unchanged", async (_name, run) => {
    const err = new ApiError("forbidden", 403);
    fetchMock.mockRejectedValue(err);
    await expect(run()).rejects.toBe(err);
  });

  it("listAllWallets stops walking when a page fails", async () => {
    fetchMock.mockResolvedValueOnce(page([{ id: "a" }], "c1")).mockRejectedValueOnce(new ApiError("boom", 500));
    await expect(wallets.listAllWallets(TOKEN)).rejects.toMatchObject({ status: 500 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

describe("helpers", () => {
  it.each([
    ["native", "XLM"],
    ["USDC", "USDC"],
    ["", ""],
  ])("displayAssetCode(%j) is %j", (code, expected) => {
    expect(wallets.displayAssetCode(code)).toBe(expected);
  });

  it.each<[string, number | null]>([
    ["1", 10_000_000],
    ["0.0000001", 1],
    ["12.5", 125_000_000],
    ["abc", null],
    ["", null],
  ])("amountToStroops(%j) is %j", (input, expected) => {
    expect(wallets.amountToStroops(input)).toBe(expected);
  });
});
