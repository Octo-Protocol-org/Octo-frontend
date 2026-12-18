// #886: wallet context lifecycle — load, reset on id change, abort, 404 masking.
import type { ReactNode } from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api";
import type { WalletView } from "./wallets";

// Hoisted so the vi.mock factories below can close over the same mocks.
const mocks = vi.hoisted(() => ({
  getWallet: vi.fn(),
  token: vi.fn((): string | null => "token"),
}));

vi.mock("./wallets", () => ({ getWallet: mocks.getWallet }));
vi.mock("./useAuth", () => ({ useAuth: () => ({ token: mocks.token() }) }));

const { WalletProvider, useWallet } = await import("./useWallet");
const getWallet = mocks.getWallet;
const tokenMock = mocks.token;

const WALLET_A: WalletView = {
  id: "wallet-a",
  network: "testnet",
  address: "GAAAA",
  custody: "non-custodial",
  label: "A",
  description: null,
};
const WALLET_B: WalletView = { ...WALLET_A, id: "wallet-b", label: "B" };

// The provider's wallet id is driven by this variable so a rerender can change it.
let currentId = "wallet-a";

function wrapper() {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <WalletProvider walletId={currentId}>{children}</WalletProvider>;
  };
}

beforeEach(() => {
  currentId = "wallet-a";
  getWallet.mockReset();
  getWallet.mockResolvedValue(WALLET_A);
  tokenMock.mockReset();
  tokenMock.mockImplementation(() => "token");
});

describe("useWallet loading", () => {
  it("starts loading and resolves the wallet for the current id", async () => {
    const { result } = renderHook(() => useWallet(currentId), { wrapper: wrapper() });
    expect(result.current.loading).toBe(true);

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.wallet).toEqual(WALLET_A);
    expect(result.current.error).toBeNull();
    expect(result.current.notFound).toBe(false);
    expect(getWallet).toHaveBeenCalledWith(
      "token",
      "wallet-a",
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    );
  });

  it("skips the request entirely while there is no token", () => {
    tokenMock.mockImplementation(() => null);
    const { result } = renderHook(() => useWallet(currentId), { wrapper: wrapper() });
    expect(result.current.loading).toBe(true);
    expect(getWallet).not.toHaveBeenCalled();
  });

  it("surfaces server errors but does not report them as not-found", async () => {
    getWallet.mockRejectedValue(new ApiError("boom", 500));
    const { result } = renderHook(() => useWallet(currentId), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.wallet).toBeNull();
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect(result.current.notFound).toBe(false);
  });

  it("keeps non-ApiError failures as errors too", async () => {
    getWallet.mockRejectedValue(new TypeError("offline"));
    const { result } = renderHook(() => useWallet(currentId), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeInstanceOf(TypeError);
  });
});

describe("useWallet not-found masking", () => {
  it.each([404, 403])("treats status %i as not-found without leaking an error", async (status) => {
    getWallet.mockRejectedValue(new ApiError("nope", status));
    const { result } = renderHook(() => useWallet(currentId), { wrapper: wrapper() });

    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toBeNull();
    expect(result.current.wallet).toBeNull();
    expect(result.current.notFound).toBe(true);
  });
});

describe("useWallet reset and refetch", () => {
  it("aborts the previous request and reloads when the wallet id changes", async () => {
    getWallet.mockImplementation((_t: string, id: string) =>
      Promise.resolve(id === "wallet-a" ? WALLET_A : WALLET_B),
    );
    const view = renderHook(() => useWallet(currentId), { wrapper: wrapper() });

    await waitFor(() => expect(view.result.current.wallet).toEqual(WALLET_A));
    const firstCall = getWallet.mock.calls[0] as unknown as [
      string,
      string,
      { signal: AbortSignal },
    ];
    expect(firstCall[2].signal.aborted).toBe(false);

    currentId = "wallet-b";
    await act(async () => {
      view.rerender();
    });

    expect(firstCall[2].signal.aborted).toBe(true);
    await waitFor(() => expect(view.result.current.wallet).toEqual(WALLET_B));
    expect(getWallet).toHaveBeenCalledTimes(2);
    expect(getWallet).toHaveBeenLastCalledWith("token", "wallet-b", expect.anything());
  });

  it("refetches the same wallet when refresh() is called", async () => {
    const { result } = renderHook(() => useWallet(currentId), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.wallet).toEqual(WALLET_A));
    getWallet.mockClear();

    act(() => result.current.refresh());

    await waitFor(() => expect(getWallet).toHaveBeenCalledTimes(1));
    expect(getWallet).toHaveBeenCalledWith("token", "wallet-a", expect.anything());
  });

  it("replaces the in-context wallet through update()", () => {
    const { result } = renderHook(() => useWallet(currentId), { wrapper: wrapper() });
    act(() => result.current.update({ ...WALLET_A, label: "renamed" }));
    expect(result.current.wallet?.label).toBe("renamed");
  });

  it("stays silent when the load is aborted before it settles", async () => {
    getWallet.mockImplementation(
      (_t: string, _id: string, opts: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          opts.signal.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        }),
    );
    const view = renderHook(() => useWallet(currentId), { wrapper: wrapper() });

    await act(async () => {
      currentId = "wallet-b";
      view.rerender();
      await Promise.resolve();
    });

    expect(view.result.current.error).toBeNull();
    expect(view.result.current.wallet).toBeNull();
  });
});
