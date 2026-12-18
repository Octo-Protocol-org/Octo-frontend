/**
 * Runtime Zod schemas derived from the hand-written TypeScript types in wallets.ts and
 * payment-links.ts. Until the backend ships a formal OpenAPI document these schemas are the
 * contract between the two services: a backend change that breaks any schema here fails CI.
 *
 * The generate-api-types script (scripts/generate-api-types.mjs) will replace this file with
 * auto-generated schemas once the OpenAPI endpoint is available; keeping it manual now means
 * the contract is still enforced, just without the generation step.
 */

import { z } from "zod";

// Stroops are serialised as decimal strings on the wire (int64 safe transport).
const Stroops = z.string().regex(/^\d+$/, "Stroops must be a non-negative integer string");

// --- Wallet types (src/lib/wallets.ts) ----------------------------------------------

export const WalletViewSchema = z.object({
  id: z.string().min(1),
  network: z.string().min(1),
  address: z.string().min(1),
  custody: z.string().min(1),
  label: z.string().nullable(),
  description: z.string().nullable(),
});

export const BalanceSchema = z.object({
  balance: z.string(),
  asset_type: z.string(),
  asset_code: z.string().nullish(),
  asset_issuer: z.string().nullish(),
});

export const AddressSchema = z.object({
  id: z.string().min(1),
  customer_ref: z.string().nullable(),
  muxed_address: z.string().min(1),
  base_address: z.string().min(1),
  memo_id: z.string().regex(/^\d+$/),
  metadata: z.unknown(),
  received_stroops: Stroops,
});

// --- Payment-link types (src/lib/payment-links.ts) ----------------------------------

export const PaymentLinkSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
  image_url: z.string().nullable(),
  redirect_url: z.string().nullable(),
  amount_usdc_stroops: Stroops.nullable(),
  active: z.boolean(),
  collected_usdc_stroops: Stroops,
  created_at: z.string().datetime({ offset: true }),
  url: z.string().url(),
});

export const PaymentIntentSchema = z.object({
  payment_id: z.string().min(1),
  deposit_address: z.string().min(1),
  amount_usdc_stroops: Stroops,
  expires_at: z.string().datetime({ offset: true }).nullish(),
});

export const PaymentStatusSchema = z.object({
  status: z.enum(["pending", "confirmed", "expired", "underpaid", "overpaid"]),
  transaction_id: z.string().nullable(),
  expected_usdc_stroops: Stroops,
  received_usdc_stroops: Stroops.nullable(),
});

export const PublicPaymentLinkSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  description: z.string().nullable(),
  image_url: z.string().nullable(),
  redirect_url: z.string().nullable(),
  amount_usdc_stroops: Stroops.nullable(),
  min_amount_usdc_stroops: Stroops.nullish(),
  max_amount_usdc_stroops: Stroops.nullish(),
  active: z.boolean(),
});

export const PublicSigningInfoSchema = z.object({
  account: z.string().min(1),
  sequence: z.string().regex(/^\d+$/),
  network_passphrase: z.string().min(1),
  base_fee_stroops: z.number().int().positive(),
});

export const SubmitPaymentResultSchema = z.object({
  status: z.enum(["confirmed", "failed"]),
  stellar_tx_hash: z.string().nullable(),
  detail: z.string().nullable(),
});
