/** Gas sponsorship config API calls + types, mirroring the octo backend. */

"use client";

import { apiFetch, ApiError, path } from "./api";
import { formatStroops } from "./amount";
import { pageQuery, type PageOpts, type Paginated } from "./pagination";

import type { AuthToken, WalletId, Stroops } from "./brands";

export type { AuthToken, WalletId };

export type SponsorshipConfig = {
  enabled: boolean;
  /** Decimal string on the wire; null means no cap. */
  per_tx_fee_cap_stroops: Stroops | null;
  /** Decimal string on the wire; null means no daily limit. */
  daily_budget_stroops: Stroops | null;
  /** Fees already reserved/spent today. Decimal string on the wire. */
  spent_today_stroops: Stroops;
};

export type SponsorshipConfigPayload = {
  enabled: boolean;
  per_tx_fee_cap_stroops: Stroops | null;
  daily_budget_stroops: Stroops | null;
};

/** Fetch the gas sponsorship config for a single wallet. */
export function getSponsorshipConfig(
  token: AuthToken,
  walletId: WalletId,
  options: { signal?: AbortSignal } = {},
) {
  return apiFetch<SponsorshipConfig>(path`/v1/wallets/${walletId}/sponsorship`, {
    token,
    signal: options.signal,
  });
}

/** Update (upsert) the gas sponsorship config for a wallet. */
export function updateSponsorshipConfig(
  token: AuthToken,
  walletId: WalletId,
  payload: SponsorshipConfigPayload,
) {
  return apiFetch<SponsorshipConfig>(path`/v1/wallets/${walletId}/sponsorship`, {
    method: "PUT",
    token,
    body: JSON.stringify(payload),
  });
}

export type SponsoredTransaction = {
  id: string;
  wallet_id: string;
  inner_tx_hash: string;
  fee_bump_tx_hash: string | null;
  /** Decimal string on the wire. */
  fee_stroops: Stroops;
  status: string;
  error: string | null;
  created_at: string;
};

export type SponsoredTxnPage = Paginated<SponsoredTransaction>;

/**
 * List a wallet's sponsored transactions, newest first (50 per page).
 * Pass the previous page's `next_cursor` to fetch the following page.
 */
export function listSponsoredTransactions(
  token: AuthToken,
  walletId: WalletId,
  opts?: PageOpts,
) {
  return apiFetch<SponsoredTxnPage>(
    path`/v1/wallets/${walletId}/sponsored-transactions` + pageQuery({ limit: opts?.limit ?? 50, before: opts?.before }),
    { token },
  );
}

/**
 * Format integer stroops as a human-readable XLM string (up to 7 dp, trailing zeros trimmed).
 * Stellar fees are tiny (base fee 100 stroops = 0.00001 XLM), so rounding to 2 dp hid them.
 */
export function stroopsToXlm(stroops: Stroops | number | bigint): string {
  return `${formatStroops(stroops)} XLM`;
}

/**
 * True when the error represents a sponsorship config that does not exist yet.
 * Prefers the machine-readable `ApiError.code`; falls back to HTTP 404 for
 * older backends that do not send a code.
 */
export function isSponsorshipConfigNotFound(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  if (err.code) return err.code === "SPONSORSHIP_CONFIG_NOT_FOUND";
  return err.status === 404;
}
