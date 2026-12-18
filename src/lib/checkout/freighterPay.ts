/**
 * Freighter-signing orchestration for the public checkout page.
 *
 * Kept out of the page component so the happy path and every failure mode can be unit-tested
 * with a mocked wallet. The page passes in `@stellar/freighter-api` and maps the result to UI.
 */

import { getPublicSigningInfo, submitPublicPayment, type PaymentIntent } from "@/lib/payment-links";
import { buildUnsignedPayment, assertNetworkConsistency } from "@/lib/sdk";
import { assertSignedMatchesBuilt, signedTxHashOf } from "@/lib/sdk/signedTxCheck";
import { usdcForNetwork } from "@/lib/network";
import { formatStroops } from "@/lib/amount";
import { errorMessage } from "@/lib/api";
import { friendlyResultMessage } from "@/lib/stellar/resultCodes";

/** The subset of `@stellar/freighter-api` this flow uses; `error` is only checked for presence. */
export type FreighterApi = {
  requestAccess: () => Promise<{ address?: string; error?: unknown }>;
  getNetworkDetails: () => Promise<{ networkPassphrase?: string; error?: unknown }>;
  signTransaction: (
    xdr: string,
    opts: { networkPassphrase: string; address: string },
  ) => Promise<{ signedTxXdr?: string; error?: unknown }>;
};

export type FreighterPayResult =
  | { outcome: "confirmed"; signedTxHash: string | null; stellarTxHash: string | null }
  | { outcome: "pending"; message: string; signedTxHash: string | null }
  | { outcome: "error"; message: string; signedTxHash: string | null };

export const FREIGHTER_MESSAGES = {
  connect: "Could not connect to Freighter. Is it installed and unlocked?",
  signingInfo: "Could not load signing info. Try again.",
  serverNetwork: "This checkout is not available on this network. No payment was made.",
  notSigned: "Freighter did not return a signed transaction.",
  submitFallback: "Could not reach Octo to submit the payment.",
  failedFallback: "The payment could not be confirmed on-chain.",
} as const;

// Human name of the network the payer must select in Freighter.
function networkName(passphrase: string): string {
  return passphrase.includes("Public") ? "Stellar Mainnet" : "Stellar Testnet";
}

/**
 * Run the Freighter checkout flow: connect → verify network → build → sign → verify → submit.
 *
 * Returns a discriminated result rather than throwing for expected failures. "pending" means a
 * signed transaction may have reached the network, so the caller must reconcile, not re-sign.
 */
export async function runFreighterPay(
  slug: string,
  intent: PaymentIntent,
  freighter: FreighterApi,
): Promise<FreighterPayResult> {
  const access = await freighter.requestAccess();
  if (access.error || !access.address) {
    return { outcome: "error", message: FREIGHTER_MESSAGES.connect, signedTxHash: null };
  }

  // Sequence must be the payer's own (it's the tx source), not the merchant's.
  let info: Awaited<ReturnType<typeof getPublicSigningInfo>>;
  try {
    info = await getPublicSigningInfo(slug, access.address);
  } catch {
    return { outcome: "error", message: FREIGHTER_MESSAGES.signingInfo, signedTxHash: null };
  }

  // A backend passphrase that differs from this build's network is not the payer's to fix.
  try {
    assertNetworkConsistency(info.network_passphrase);
  } catch {
    return { outcome: "error", message: FREIGHTER_MESSAGES.serverNetwork, signedTxHash: null };
  }

  // Verify Freighter is on the same network before building anything for it to sign.
  const networkDetails = await freighter.getNetworkDetails();
  if (networkDetails.error || networkDetails.networkPassphrase !== info.network_passphrase) {
    return {
      outcome: "error",
      message: `Switch Freighter to ${networkName(info.network_passphrase)} and try again.`,
      signedTxHash: null,
    };
  }

  const unsignedXdr = buildUnsignedPayment(access.address, info, {
    destination: intent.deposit_address,
    amount: formatStroops(intent.amount_usdc_stroops),
    asset: usdcForNetwork(info.network_passphrase),
  });

  const signed = await freighter.signTransaction(unsignedXdr, {
    networkPassphrase: info.network_passphrase,
    address: access.address,
  });
  if (signed.error || !signed.signedTxXdr) {
    return { outcome: "error", message: FREIGHTER_MESSAGES.notSigned, signedTxHash: null };
  }

  // Never submit anything other than the exact transaction we built (wallet tampering guard).
  let signedTxHash: string | null;
  try {
    assertSignedMatchesBuilt(unsignedXdr, signed.signedTxXdr, info.network_passphrase);
    signedTxHash = signedTxHashOf(signed.signedTxXdr, info.network_passphrase);
  } catch (err) {
    return { outcome: "error", message: errorMessage(err, FREIGHTER_MESSAGES.notSigned), signedTxHash: null };
  }

  // A timeout or network error doesn't mean the payment failed: it may still land on-chain.
  let result: Awaited<ReturnType<typeof submitPublicPayment>>;
  try {
    result = await submitPublicPayment(slug, signed.signedTxXdr, intent.payment_id);
  } catch (err) {
    return { outcome: "pending", message: errorMessage(err, FREIGHTER_MESSAGES.submitFallback), signedTxHash };
  }

  if (result.status === "confirmed") {
    return { outcome: "confirmed", signedTxHash, stellarTxHash: result.stellar_tx_hash ?? null };
  }
  return {
    outcome: "error",
    message: friendlyResultMessage(result.detail, FREIGHTER_MESSAGES.failedFallback),
    signedTxHash,
  };
}
