// #884: the gas tank status read must target only the owning wallet's endpoint.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiFetch } from "./api";
import { getGasTank } from "./gasTankApi";

vi.mock("./api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./api")>()),
  apiFetch: vi.fn(),
}));

const calls = apiFetch as unknown as ReturnType<typeof vi.fn>;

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

describe("getGasTank request shape", () => {
  it("reads the wallet's gas tank with the session token", async () => {
    await getGasTank("token", "wallet-1");
    expect(recorded()).toEqual([
      { path: "/v1/wallets/wallet-1/gas-tank", init: { token: "token" } },
    ]);
  });

  it("URL-encodes the wallet id so it cannot escape its path segment", async () => {
    await getGasTank("token", "a/b?x=1");
    expect(recorded()[0]!.path).toBe("/v1/wallets/a%2Fb%3Fx%3D1/gas-tank");
  });

  it("resolves to the status body the API returns", async () => {
    calls.mockResolvedValueOnce({ gas_tank_address: null, funded: false });
    await expect(getGasTank("token", "w")).resolves.toEqual({
      gas_tank_address: null,
      funded: false,
    });
  });
});
