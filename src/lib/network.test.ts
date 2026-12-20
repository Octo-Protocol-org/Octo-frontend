import { describe, it, expect, vi, afterEach } from "vitest";
import {
  explorerAccountUrl,
  explorerTxUrl,
  isOfflineError,
  network,
  onOnline,
  usdcForNetwork,
} from "./network";

const MAINNET_PASSPHRASE = "Public Global Stellar Network ; September 2015";
const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
const USDC_ISSUER_MAINNET =
  "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN";
const USDC_ISSUER_TESTNET =
  "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";

describe("usdcForNetwork", () => {
  it("returns Circle mainnet issuer for the mainnet passphrase", () => {
    const usdc = usdcForNetwork(MAINNET_PASSPHRASE);
    expect(usdc.issuer).toBe(USDC_ISSUER_MAINNET);
    expect(usdc.code).toBe("USDC");
  });

  it("returns testnet issuer for the testnet passphrase", () => {
    const usdc = usdcForNetwork(TESTNET_PASSPHRASE);
    expect(usdc.issuer).toBe(USDC_ISSUER_TESTNET);
  });

  it("throws on invalid input", () => {
    expect(() => usdcForNetwork("")).toThrow();
    expect(() => usdcForNetwork("Some Other Network")).toThrow();
  });
});
describe("explorer URL helpers", () => {
  const base = network.explorerBase;
  const hash = "a".repeat(64);

  it("builds tx and account URLs for well-formed input", () => {
    expect(explorerTxUrl(hash)).toBe(`${base}/tx/${hash}`);
    expect(explorerTxUrl(` ${hash.toUpperCase()} `)).toBe(`${base}/tx/${hash.toUpperCase()}`);
    expect(explorerAccountUrl(USDC_ISSUER_TESTNET)).toBe(`${base}/account/${USDC_ISSUER_TESTNET}`);
  });

  it.each(["../../evil", "..", `${hash}?x=1`, `${hash}#frag`, `${hash.slice(1)}/`, "", hash.slice(1)])(
    "returns null instead of a URL for %j",
    (value) => {
      expect(explorerTxUrl(value)).toBeNull();
      expect(explorerAccountUrl(value)).toBeNull();
    },
  );

  it("returns null for an address with a bad checksum", () => {
    expect(explorerAccountUrl(`${USDC_ISSUER_TESTNET.slice(0, -1)}B`)).toBeNull();
  });
});

describe("isOfflineError", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("detects a fetch TypeError as offline", () => {
    expect(isOfflineError(new TypeError("Failed to fetch"))).toBe(true);
    expect(isOfflineError(new TypeError("NetworkError when attempting to fetch resource."))).toBe(true);
  });

  it("detects DNS resolution failures as offline", () => {
    expect(isOfflineError(new TypeError("fetch failed: getaddrinfo ENOTFOUND horizon.stellar.org"))).toBe(true);
    expect(isOfflineError(new Error("getaddrinfo EAI_AGAIN horizon.stellar.org"))).toBe(true);
  });

  it("treats any error as offline when navigator.onLine is false", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    expect(isOfflineError(new Error("something else"))).toBe(true);
  });

  it("returns false for unrelated errors while online", () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(true);
    expect(isOfflineError(new Error("horizon returned 400"))).toBe(false);
    expect(isOfflineError("not an error")).toBe(false);
  });
});

describe("onOnline", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("invokes the callback when the browser reports online and returns an unsubscribe", () => {
    const listeners: Array<() => void> = [];
    const addSpy = vi
      .spyOn(window, "addEventListener")
      .mockImplementation((type, listener) => {
        if (type === "online") listeners.push(listener as () => void);
      });
    const removeSpy = vi.spyOn(window, "removeEventListener").mockImplementation(() => {});

    const callback = vi.fn();
    const unsubscribe = onOnline(callback);

    expect(addSpy).toHaveBeenCalledWith("online", expect.any(Function));
    listeners.forEach((listener) => listener());
    expect(callback).toHaveBeenCalledTimes(1);

    unsubscribe();
    expect(removeSpy).toHaveBeenCalledWith("online", expect.any(Function));
  });
});
