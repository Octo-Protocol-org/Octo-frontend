/**
 * Single source of truth for Stellar network-specific values.
 * Driven by NEXT_PUBLIC_STELLAR_NETWORK ("testnet" | "mainnet").
 * An unknown value throws at module-load time so the build fails fast.
 */

import { isValidStellarAddress } from "./stellar/address";

const raw = process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? "testnet";

type NetworkConfig = {
  /** Human-readable name shown in UI labels and banners. */
  displayName: string;
  /** Stellar network passphrase used to sign and verify transactions. */
  passphrase: string;
  /** USDC asset code and issuer for this network. */
  usdc: { code: string; issuer: string };
  /** Base URL for stellar.expert explorer links (no trailing slash). */
  explorerBase: string;
  /** True only on testnet — gates the "test mode" banner and network badges. */
  isTestnet: boolean;
};

const CONFIGS: Record<string, NetworkConfig> = {
  testnet: {
    displayName: "Testnet",
    passphrase: "Test SDF Network ; September 2015",
    usdc: {
      code: "USDC",
      issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    },
    explorerBase: "https://stellar.expert/explorer/testnet",
    isTestnet: true,
  },
  mainnet: {
    displayName: "Mainnet",
    passphrase: "Public Global Stellar Network ; September 2015",
    usdc: {
      code: "USDC",
      // Canonical Circle USDC issuer on Stellar mainnet.
      issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    },
    explorerBase: "https://stellar.expert/explorer/public",
    isTestnet: false,
  },
};

const config = CONFIGS[raw];
if (!config) {
  throw new Error(
    `Unknown NEXT_PUBLIC_STELLAR_NETWORK value "${raw}". Must be "testnet" or "mainnet".`,
  );
}

export const network: NetworkConfig = config;

export const NETWORK_CONFIGS: Record<string, NetworkConfig> = CONFIGS;

/** Returns the per-network config for a Stellar network passphrase; throws on unknown input. */
export function configForPassphrase(passphrase: string): NetworkConfig {
  const found = Object.values(CONFIGS).find((c) => c.passphrase === passphrase);
  if (!found) throw new Error(`Unknown network passphrase "${passphrase}".`);
  return found;
}

/** Returns the USDC asset for a Stellar network passphrase; throws on unknown input. */
export function usdcForNetwork(passphrase: string): { code: string; issuer: string } {
  return configForPassphrase(passphrase).usdc;
}

/** Returns the stellar.expert URL for a transaction hash, or null if it isn't a 64-hex-char hash. */
export function explorerTxUrl(hash: string): string | null {
  const value = hash.trim();
  if (!/^[0-9a-f]{64}$/i.test(value)) return null;
  return `${network.explorerBase}/tx/${encodeURIComponent(value)}`;
}

/** Returns the stellar.expert URL for an account address, or null if it isn't a valid G…/M… address. */
export function explorerAccountUrl(address: string): string | null {
  const value = address.trim();
  if (!isValidStellarAddress(value)) return null;
  return `${network.explorerBase}/account/${encodeURIComponent(value)}`;
}

/** Friendly message shown when the browser reports no connectivity. */
export const OFFLINE_MESSAGE = "You appear to be offline. Check your connection and try again.";

/** Friendly message shown when a host cannot be resolved (DNS failure). */
export const DNS_FAILURE_MESSAGE =
  "We couldn't reach the server. Check your connection or try again shortly.";

/** True when the browser reports that it is currently offline. */
export function isBrowserOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/**
 * True when the error looks like a network/connectivity failure rather than an
 * application-level error: fetch `TypeError: Failed to fetch`, DNS resolution
 * failures, or any error raised while the browser is offline.
 */
export function isOfflineError(error: unknown): boolean {
  if (isBrowserOffline()) return true;
  if (error instanceof TypeError) return true;

  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const normalized = message.toLowerCase();

  return (
    normalized.includes("failed to fetch") ||
    normalized.includes("networkerror") ||
    normalized.includes("network request failed") ||
    normalized.includes("load failed") ||
    normalized.includes("err_name_not_resolved") ||
    normalized.includes("err_internet_disconnected") ||
    normalized.includes("err_network") ||
    normalized.includes("enotfound") ||
    normalized.includes("eai_again") ||
    normalized.includes("getaddrinfo") ||
    normalized.includes("dns")
  );
}

/** True when the error specifically indicates a DNS/host resolution failure. */
export function isDnsError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const normalized = message.toLowerCase();

  return (
    normalized.includes("err_name_not_resolved") ||
    normalized.includes("enotfound") ||
    normalized.includes("eai_again") ||
    normalized.includes("getaddrinfo") ||
    normalized.includes("dns")
  );
}

/**
 * Maps an error to a user-facing message, replacing raw fetch/network errors
 * (e.g. `TypeError: Failed to fetch`) with a friendly offline/DNS message.
 * Non-network errors are returned unchanged.
 */
export function friendlyNetworkMessage(error: unknown): string {
  if (isOfflineError(error)) {
    return isDnsError(error) && !isBrowserOffline() ? DNS_FAILURE_MESSAGE : OFFLINE_MESSAGE;
  }
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "Something went wrong.";
}

/**
 * Registers a listener that fires when the browser reports it is back online.
 * Returns an unsubscribe function. Safe to call in non-browser environments.
 */
export function onOnline(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("online", callback);
  return () => window.removeEventListener("online", callback);
}
