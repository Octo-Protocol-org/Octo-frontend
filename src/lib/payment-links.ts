/** Payment link API calls + types, mirroring the octo backend. */

"use client";

import { ApiError, apiFetch, path } from "./api";
import { parseAmount, toApiStroops } from "./amount";
import type { AuthToken, WalletId, Stroops } from "./brands";
import { pageQuery, type Paginated, type PageOpts } from "./pagination";
import { isValidEmail } from "./validation";

export { isValidEmail };

export type PaymentLink = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  image_url: string | null;
  redirect_url: string | null;
  /** null means flexible: the payer chooses the amount. Decimal string on the wire. */
  amount_usdc_stroops: Stroops | null;
  active: boolean;
  /** Lifetime total collected. Decimal string on the wire. */
  collected_usdc_stroops: Stroops;
  created_at: string;
  /** Full hosted checkout URL, e.g. `https://app.octo.dev/pay/ab12cd34ef`. */
  url: string;
  /** ISO time after which checkout refuses payments; null or absent means no expiry. */
  expires_at?: string | null;
  /** Confirmed payments allowed before the link closes; null or absent means unlimited. */
  max_payments?: number | null;
  /** Confirmed payments so far, counted against `max_payments`. */
  payment_count?: number;
};

/** What a payer would see right now; the backend enforces this, the UI only mirrors it. */
export type LinkAvailability = "active" | "inactive" | "expired" | "used_up";

/** True only for a valid timestamp at or before `now`; an unparseable value is left to the backend. */
export function isPastExpiry(expiresAt: string | null | undefined, now = Date.now()): boolean {
  if (!expiresAt) return false;
  const ms = Date.parse(expiresAt);
  return Number.isFinite(ms) && ms <= now;
}

export function linkAvailability(
  link: Pick<PaymentLink, "active" | "expires_at" | "max_payments" | "payment_count">,
  now = Date.now(),
): LinkAvailability {
  if (!link.active) return "inactive";
  if (isPastExpiry(link.expires_at, now)) return "expired";
  if (link.max_payments != null && (link.payment_count ?? 0) >= link.max_payments) return "used_up";
  return "active";
}

/** Upper bound on `max_payments`, so a typo cannot produce an absurd limit. */
export const MAX_PAYMENTS_LIMIT = 1_000_000;

/** Parses the optional "maximum uses" field: blank means unlimited (null). */
export function parseMaxPayments(input: string): { value: number | null } | { error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { value: null };
  if (!/^\d+$/.test(trimmed)) return { error: "Maximum uses must be a whole number." };
  const value = Number(trimmed);
  if (value < 1 || value > MAX_PAYMENTS_LIMIT) {
    return { error: `Maximum uses must be between 1 and ${MAX_PAYMENTS_LIMIT.toLocaleString("en-US")}.` };
  }
  return { value };
}

/** Parses a `datetime-local` value (local time) into an ISO string: blank means no expiry (null). */
export function parseExpiry(input: string, now = Date.now()): { value: string | null } | { error: string } {
  const trimmed = input.trim();
  if (!trimmed) return { value: null };
  const ms = new Date(trimmed).getTime();
  if (!Number.isFinite(ms)) return { error: "Enter a valid expiry date and time." };
  if (ms <= now) return { error: "The expiry must be in the future." };
  return { value: new Date(ms).toISOString() };
}

/** Formats an ISO time as a `datetime-local` value in the viewer's time zone, or "" when absent. */
export function toDateTimeLocal(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export type PaymentLinkStatusFilter = "all" | "active" | "inactive";

export type PaymentLinkFilters = {
  status?: PaymentLinkStatusFilter;
  /** Matched against the link name by the backend. */
  search?: string;
};

/** Cap on the search term sent to the API. */
export const PAYMENT_LINK_SEARCH_MAX = 100;

/** Page query plus `status` and `q` filters; URLSearchParams does the encoding. */
export function paymentLinkListQuery(opts?: PageOpts & PaymentLinkFilters): string {
  const params = new URLSearchParams(pageQuery(opts).slice(1));
  if (opts?.status && opts.status !== "all") params.set("status", opts.status);
  const search = opts?.search?.trim().slice(0, PAYMENT_LINK_SEARCH_MAX);
  if (search) params.set("q", search);
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** Whether a link belongs in a list filtered by `status`, used after local edits. */
export function matchesStatusFilter(link: Pick<PaymentLink, "active">, status: PaymentLinkStatusFilter): boolean {
  return status === "all" || (status === "active") === link.active;
}

/** First page of payment links up to `limit` rows — name reflects the partial view returned. */
export async function listRecentPaymentLinks(
  token: AuthToken,
  walletId: WalletId,
  limit = 20,
): Promise<PaymentLink[]> {
  const page = await apiFetch<Paginated<PaymentLink>>(
    path`/v1/wallets/${walletId}/payment-links` + pageQuery({ limit }),
    { token },
  );
  return page.data;
}

/** Paginated payment links, preserving `next_cursor` for page controls; filters ride on every page. */
export function listPaymentLinksPage(
  token: AuthToken,
  walletId: WalletId,
  opts?: PageOpts & PaymentLinkFilters,
): Promise<Paginated<PaymentLink>> {
  return apiFetch<Paginated<PaymentLink>>(
    path`/v1/wallets/${walletId}/payment-links` + paymentLinkListQuery(opts),
    { token, signal: opts?.signal },
  );
}

/** One payment recorded against a link. Owner-only: carries payer name/email. */
export type PaymentLinkPayment = {
  id: string;
  payer_name: string | null;
  payer_email: string | null;
  /** Decimal string on the wire. */
  amount_usdc_stroops: Stroops;
  /** "pending" | "confirmed". */
  status: string;
  transaction_id: string | null;
  created_at: string;
};

export function listPaymentLinkPayments(
  token: AuthToken,
  walletId: WalletId,
  linkId: string,
  opts?: PageOpts,
): Promise<Paginated<PaymentLinkPayment>> {
  return apiFetch<Paginated<PaymentLinkPayment>>(
    path`/v1/wallets/${walletId}/payment-links/${linkId}/payments` + pageQuery(opts),
    { token, signal: opts?.signal },
  );
}

export function createPaymentLink(
  token: AuthToken,
  walletId: WalletId,
  params: {
    name: string;
    description?: string;
    imageUrl?: string;
    redirectUrl?: string;
    amountUsdcStroops?: number;
    /** ISO time; omitted when the link never expires. */
    expiresAt?: string | null;
    /** Omitted when the link takes unlimited payments. */
    maxPayments?: number | null;
  },
) {
  return apiFetch<PaymentLink>(path`/v1/wallets/${walletId}/payment-links`, {
    method: "POST",
    token,
    body: JSON.stringify({
      name: params.name,
      description: params.description || null,
      image_url: params.imageUrl || null,
      redirect_url: params.redirectUrl || null,
      amount_usdc_stroops: params.amountUsdcStroops ?? null,
      // Only sent when set, so a backend without these fields still accepts plain links.
      ...(params.expiresAt ? { expires_at: params.expiresAt } : {}),
      ...(params.maxPayments != null ? { max_payments: params.maxPayments } : {}),
    }),
  });
}

export function getPaymentLink(
  token: AuthToken,
  walletId: WalletId,
  linkId: string,
) {
  return apiFetch<PaymentLink>(
    path`/v1/wallets/${walletId}/payment-links/${linkId}`,
    { token },
  );
}

export function setPaymentLinkActive(
  token: AuthToken,
  walletId: WalletId,
  linkId: string,
  active: boolean,
) {
  return apiFetch<PaymentLink>(
    path`/v1/wallets/${walletId}/payment-links/${linkId}`,
    {
      method: "PUT",
      token,
      body: JSON.stringify({ active }),
    },
  );
}

// --- Public pay page (no token — anyone with the link) --------------------

export type PublicPaymentLink = {
  name: string;
  description: string | null;
  image_url: string | null;
  redirect_url: string | null;
  /** null means flexible. Decimal string on the wire. */
  amount_usdc_stroops: Stroops | null;
  /** Backend-enforced minimum for flexible links, in USDC stroops. Falls back to MIN_FLEXIBLE_USD. Decimal string on the wire. */
  min_amount_usdc_stroops?: Stroops | null;
  /** Optional backend-enforced maximum for flexible links, in USDC stroops. Decimal string on the wire. */
  max_amount_usdc_stroops?: Stroops | null;
  deposit_address: string;
  asset_code: string;
  /** ISO time after which the link stops accepting payments. Usage counts stay private to the merchant. */
  expires_at?: string | null;
};

/** 410 Gone is how the API reports an expired or used-up link (404 means unknown or deactivated). */
export function isLinkClosedError(err: unknown): boolean {
  return err instanceof ApiError && err.status === 410;
}

export function getPublicPaymentLink(slug: string) {
  return apiFetch<PublicPaymentLink>(path`/v1/pay/${slug}`);
}

/** True when the error is a "payment link not found" response, checked by machine code. */
export function isPaymentLinkNotFoundError(err: unknown): boolean {
  return err instanceof ApiError && err.code === "payment_link_not_found";
}

export type PaymentIntent = {
  payment_id: string;
  deposit_address: string;
  /** Decimal string on the wire. */
  amount_usdc_stroops: Stroops;
  /** ISO timestamp after which the intent can no longer be paid, when the API provides it. */
  expires_at?: string | null;
};

export function createPaymentIntent(
  slug: string,
  params: { payerName?: string; payerEmail?: string; amountUsdcStroops?: number },
) {
  return apiFetch<PaymentIntent>(path`/v1/pay/${slug}/intent`, {
    method: "POST",
    body: JSON.stringify({
      payer_name: params.payerName || null,
      payer_email: params.payerEmail || null,
      amount_usdc_stroops: params.amountUsdcStroops ?? null,
    }),
  });
}

/** True when the error is an invalid/out-of-bounds amount response, checked by machine code. */
export function isInvalidAmountError(err: unknown): boolean {
  return err instanceof ApiError && err.code === "invalid_amount";
}

export type PaymentStatus = {
  /** "pending" | "confirmed" | "expired" | "underpaid" | "overpaid". */
  status: string;
  transaction_id: string | null;
  /** Decimal string on the wire. */
  expected_usdc_stroops: Stroops;
  /** What actually landed on-chain, once a deposit has been matched. Decimal string on the wire. */
  received_usdc_stroops: Stroops | null;
};

export function getPaymentStatus(slug: string, paymentId: string) {
  return apiFetch<PaymentStatus>(path`/v1/pay/${slug}/payments/${paymentId}`);
}

/** True when the error is a payment intent not found/expired response, checked by machine code. */
export function isPaymentIntentUnavailableError(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.code === "payment_not_found" || err.code === "payment_expired")
  );
}

export type PublicSigningInfo = {
  account: string;
  sequence: string;
  network_passphrase: string;
  base_fee_stroops: number;
};

/** `account` should be the PAYER's own address (e.g. from Freighter) — its sequence is what the
 * built transaction must use, since that account is the transaction's source. */
export function getPublicSigningInfo(slug: string, account?: string) {
  const qs = account ? `?account=${encodeURIComponent(account)}` : "";
  return apiFetch<PublicSigningInfo>(path`/v1/pay/${slug}/signing-info` + qs);
}

export type SubmitPaymentResult = {
  /** "confirmed" | "failed". */
  status: string;
  stellar_tx_hash: string | null;
  detail: string | null;
};

/**
 * Relay a payer-signed (e.g. Freighter) payment to this payment's deposit address.
 *
 * `paymentId` identifies the intent being paid: each intent has its own muxed address, and the
 * server validates the transaction's destination against that address.
 */
export function submitPublicPayment(
  slug: string,
  transactionXdr: string,
  paymentId: string,
) {
  return apiFetch<SubmitPaymentResult>(path`/v1/pay/${slug}/submit-signed`, {
    method: "POST",
    body: JSON.stringify({
      transaction_xdr: transactionXdr,
      payment_id: paymentId,
    }),
  });
}

/** True when the error is a rejected/duplicate transaction submission, checked by machine code. */
export function isTransactionRejectedError(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.code === "transaction_rejected" || err.code === "transaction_already_submitted")
  );
}

/** Parse a decimal USD amount string into integer USDC stroops, or null if invalid. */
export function usdAmountToStroops(usd: string): number | null {
  return toApiStroops(parseAmount(usd));
}

/** Default minimum for flexible-amount links: $0.01 (10,000 stroops). */
export const MIN_FLEXIBLE_USD = 0.01;

/** Effective min/max (in USDC stroops as strings) for a flexible link, falling back to MIN_FLEXIBLE_USD. */
export function flexibleAmountBounds(link: PublicPaymentLink): {
  minStroops: Stroops;
  maxStroops: Stroops | null;
} {
  const minStroops: Stroops =
    (link.min_amount_usdc_stroops as Stroops | null | undefined) ??
    (String(Math.round(MIN_FLEXIBLE_USD * 10_000_000)) as Stroops);
  return {
    minStroops,
    maxStroops: (link.max_amount_usdc_stroops as Stroops | null | undefined) ?? null,
  };
}


