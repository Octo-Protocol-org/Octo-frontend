/**
 * Tests for the Freighter signing path on the checkout page (issue #889).
 *
 * `@stellar/freighter-api` is mocked at the module level and passed in exactly as the page does,
 * so the real XDR build / signed-tx verification code runs against a fake wallet.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  Networks,
  Keypair,
  Account,
  TransactionBuilder,
  Transaction,
  Operation,
  Asset,
} from "@stellar/stellar-base";
import * as freighterModule from "@stellar/freighter-api";
import { runFreighterPay, FREIGHTER_MESSAGES } from "./freighterPay";
import { SIGNED_TX_MISMATCH_MESSAGE } from "@/lib/sdk/signedTxCheck";
import type { PaymentIntent } from "@/lib/payment-links";
import type { Stroops } from "@/lib/brands";

vi.mock("@stellar/freighter-api", () => ({
  requestAccess: vi.fn(),
  getNetworkDetails: vi.fn(),
  signTransaction: vi.fn(),
}));

vi.mock("@/lib/payment-links", () => ({
  getPublicSigningInfo: vi.fn(),
  submitPublicPayment: vi.fn(),
}));

// Real XDR helpers, but the configured-network check is controllable per test.
vi.mock("@/lib/sdk", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/sdk")>();
  return { ...actual, assertNetworkConsistency: vi.fn() };
});

import { getPublicSigningInfo, submitPublicPayment } from "@/lib/payment-links";
import { assertNetworkConsistency } from "@/lib/sdk";

const PASSPHRASE = Networks.TESTNET;
const payer = Keypair.random();
const merchant = Keypair.random();
const attacker = Keypair.random();

const SIGNING_INFO = {
  account: payer.publicKey(),
  sequence: "100",
  network_passphrase: PASSPHRASE,
  base_fee_stroops: 100,
};

const INTENT: PaymentIntent = {
  payment_id: "pay_abc123",
  deposit_address: merchant.publicKey(),
  amount_usdc_stroops: "10000000" as unknown as Stroops,
  expires_at: null,
};

const freighter = vi.mocked(freighterModule);

// Signs whatever XDR it is given with the payer key, like an honest wallet.
async function honestSign(xdr: string) {
  const tx = TransactionBuilder.fromXDR(xdr, PASSPHRASE) as Transaction;
  tx.sign(payer);
  return { signedTxXdr: tx.toXDR(), signerAddress: payer.publicKey() };
}

// A wallet that swaps in a payment to a different destination before signing.
async function tamperingSign() {
  const tx = new TransactionBuilder(new Account(payer.publicKey(), "100"), {
    fee: "100",
    networkPassphrase: PASSPHRASE,
  })
    .addOperation(Operation.payment({ destination: attacker.publicKey(), asset: Asset.native(), amount: "1" }))
    .setTimeout(300)
    .build();
  tx.sign(payer);
  return { signedTxXdr: tx.toXDR(), signerAddress: payer.publicKey() };
}

beforeEach(() => {
  vi.clearAllMocks();
  freighter.requestAccess.mockResolvedValue({ address: payer.publicKey() });
  freighter.getNetworkDetails.mockResolvedValue({
    network: "TESTNET",
    networkUrl: "https://horizon-testnet.stellar.org",
    networkPassphrase: PASSPHRASE,
  });
  freighter.signTransaction.mockImplementation(honestSign);
  vi.mocked(getPublicSigningInfo).mockResolvedValue(SIGNING_INFO);
  vi.mocked(assertNetworkConsistency).mockImplementation(() => {});
  vi.mocked(submitPublicPayment).mockResolvedValue({
    status: "confirmed",
    stellar_tx_hash: "a".repeat(64),
    detail: null,
  });
});

describe("runFreighterPay — happy path", () => {
  it("confirms and returns both the signed and on-chain hashes", async () => {
    const result = await runFreighterPay("my-slug", INTENT, freighter);
    expect(result).toEqual({
      outcome: "confirmed",
      signedTxHash: expect.stringMatching(/^[0-9a-f]{64}$/),
      stellarTxHash: "a".repeat(64),
    });
  });

  it("fetches signing info for the payer and submits against the intent", async () => {
    await runFreighterPay("my-slug", INTENT, freighter);
    expect(getPublicSigningInfo).toHaveBeenCalledWith("my-slug", payer.publicKey());
    expect(freighter.signTransaction).toHaveBeenCalledWith(expect.any(String), {
      networkPassphrase: PASSPHRASE,
      address: payer.publicKey(),
    });
    expect(submitPublicPayment).toHaveBeenCalledWith("my-slug", expect.any(String), "pay_abc123");
  });
});

describe("runFreighterPay — connection", () => {
  it.each([
    ["Freighter reports an error", { address: "", error: { code: -1, message: "User declined" } }],
    ["no address is returned", { address: "" }],
  ])("shows the connect message when %s", async (_label, access) => {
    freighter.requestAccess.mockResolvedValue(access);
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toEqual({ outcome: "error", message: FREIGHTER_MESSAGES.connect, signedTxHash: null });
    expect(getPublicSigningInfo).not.toHaveBeenCalled();
  });

  it("shows a retry message when signing info cannot be loaded", async () => {
    vi.mocked(getPublicSigningInfo).mockRejectedValue(new Error("502"));
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toMatchObject({ outcome: "error", message: FREIGHTER_MESSAGES.signingInfo });
  });
});

describe("runFreighterPay — network mismatch", () => {
  it("asks the payer to switch networks and never requests a signature", async () => {
    freighter.getNetworkDetails.mockResolvedValue({
      network: "PUBLIC",
      networkUrl: "https://horizon.stellar.org",
      networkPassphrase: Networks.PUBLIC,
    });
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toMatchObject({ outcome: "error", message: "Switch Freighter to Stellar Testnet and try again." });
    expect(freighter.signTransaction).not.toHaveBeenCalled();
  });

  it("names Mainnet when the checkout runs on the public network", async () => {
    vi.mocked(getPublicSigningInfo).mockResolvedValue({ ...SIGNING_INFO, network_passphrase: Networks.PUBLIC });
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toMatchObject({ outcome: "error", message: "Switch Freighter to Stellar Mainnet and try again." });
  });

  it("treats a getNetworkDetails error as a mismatch", async () => {
    freighter.getNetworkDetails.mockResolvedValue({
      network: "",
      networkUrl: "",
      networkPassphrase: "",
      error: { code: -1, message: "locked" },
    });
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toMatchObject({ outcome: "error", message: "Switch Freighter to Stellar Testnet and try again." });
    expect(freighter.signTransaction).not.toHaveBeenCalled();
  });

  it("stops without blaming the payer when the backend is on a different network than this build", async () => {
    vi.mocked(assertNetworkConsistency).mockImplementation(() => {
      throw new Error("Network mismatch");
    });
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toEqual({ outcome: "error", message: FREIGHTER_MESSAGES.serverNetwork, signedTxHash: null });
    expect(freighter.getNetworkDetails).not.toHaveBeenCalled();
    expect(freighter.signTransaction).not.toHaveBeenCalled();
  });
});

describe("runFreighterPay — signing", () => {
  it("shows the not-signed message when the payer rejects in Freighter", async () => {
    freighter.signTransaction.mockResolvedValue({
      signedTxXdr: "",
      signerAddress: "",
      error: { code: -4, message: "User declined access" },
    });
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toEqual({ outcome: "error", message: FREIGHTER_MESSAGES.notSigned, signedTxHash: null });
    expect(submitPublicPayment).not.toHaveBeenCalled();
  });

  it("refuses to submit a signed transaction that differs from the one built", async () => {
    freighter.signTransaction.mockImplementation(tamperingSign);
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toEqual({ outcome: "error", message: SIGNED_TX_MISMATCH_MESSAGE, signedTxHash: null });
    expect(submitPublicPayment).not.toHaveBeenCalled();
  });
});

describe("runFreighterPay — submission", () => {
  it("returns pending with the signed hash on a timeout, so the page reconciles instead of re-signing", async () => {
    vi.mocked(submitPublicPayment).mockRejectedValue(new Error("Request timed out. Check your connection and try again."));
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toEqual({
      outcome: "pending",
      message: "Request timed out. Check your connection and try again.",
      signedTxHash: expect.stringMatching(/^[0-9a-f]{64}$/),
    });
  });

  it("explains a failed on-chain result in plain language", async () => {
    vi.mocked(submitPublicPayment).mockResolvedValue({ status: "failed", stellar_tx_hash: null, detail: "tx_too_late" });
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toMatchObject({ outcome: "error", message: expect.stringMatching(/expired before it was confirmed/) });
    expect(result.signedTxHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it("falls back to a generic message when the failure detail is unknown", async () => {
    vi.mocked(submitPublicPayment).mockResolvedValue({ status: "failed", stellar_tx_hash: null, detail: null });
    const result = await runFreighterPay("slug", INTENT, freighter);
    expect(result).toMatchObject({ outcome: "error", message: FREIGHTER_MESSAGES.failedFallback });
  });
});
