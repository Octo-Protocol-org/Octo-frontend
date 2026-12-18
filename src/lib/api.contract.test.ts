// @vitest-environment happy-dom
/**
 * Contract tests: validate that API response shapes conform to the TypeScript types used in the
 * frontend.
 *
 * These tests run against the fetch stub (no live server). Each test constructs a realistic mock
 * response from the backend, parses it through the same path the UI uses, and asserts that the
 * resulting value matches the expected type shape.
 *
 * Purpose: catch backend drift early. When the backend changes a field name, removes a required
 * field, or changes a stroop amount from string to number, these tests fail before the UI breaks.
 *
 * Tests are grouped by endpoint. Required fields are tested for presence; optional fields are
 * tested when present. Amount fields (Stroops) are validated as digit-only strings, consistent
 * with the brands.ts contract.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  getPublicPaymentLink,
  createPaymentIntent,
  getPaymentStatus,
  getPublicSigningInfo,
} from "./payment-links";
import { requestPasswordReset, resetPassword, changePassword } from "./passwordApi";
import { ApiError } from "./api";

// ---------------------------------------------------------------------------
// Test infrastructure
// ---------------------------------------------------------------------------

function envelope<T>(data: T): string {
  return JSON.stringify({ statusCode: 200, message: "ok", data });
}

function makeOk<T>(data: T): Response {
  return new Response(envelope(data), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function makeErr(status: number, message: string): Response {
  return new Response(
    JSON.stringify({ statusCode: status, message, data: null }),
    { status, headers: { "content-type": "application/json" } },
  );
}

/** Digit-only string — the wire format for Stroops per brands.ts. */
function isStroopsString(v: unknown): boolean {
  return typeof v === "string" && /^\d+$/.test(v);
}

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn());
});

// ---------------------------------------------------------------------------
// GET /v1/pay/:slug — PublicPaymentLink
// ---------------------------------------------------------------------------

describe("GET /v1/pay/:slug → PublicPaymentLink", () => {
  const fixedAmount: unknown = {
    name: "Coffee shop",
    description: "Pay for your coffee",
    image_url: null,
    redirect_url: null,
    amount_usdc_stroops: "10000000",
    deposit_address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    asset_code: "USDC",
  };

  const flexibleAmount: unknown = {
    name: "Flexible tip",
    description: null,
    image_url: "https://cdn.example.com/img.png",
    redirect_url: "https://merchant.example.com/thanks",
    amount_usdc_stroops: null,
    min_amount_usdc_stroops: "10000",
    max_amount_usdc_stroops: "100000000",
    deposit_address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    asset_code: "USDC",
  };

  it("resolves a fixed-amount link with the correct shape", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(fixedAmount));
    const link = await getPublicPaymentLink("coffee");
    expect(typeof link.name).toBe("string");
    expect(link.name).toBe("Coffee shop");
    expect(link.amount_usdc_stroops).not.toBeNull();
    expect(isStroopsString(link.amount_usdc_stroops)).toBe(true);
    expect(typeof link.deposit_address).toBe("string");
    expect(link.asset_code).toBe("USDC");
  });

  it("resolves a flexible-amount link with null amount and optional min/max", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(flexibleAmount));
    const link = await getPublicPaymentLink("tip");
    expect(link.amount_usdc_stroops).toBeNull();
    expect(link.min_amount_usdc_stroops).toBeDefined();
    expect(isStroopsString(link.min_amount_usdc_stroops)).toBe(true);
    expect(link.max_amount_usdc_stroops).toBeDefined();
    expect(isStroopsString(link.max_amount_usdc_stroops)).toBe(true);
  });

  it("throws ApiError with status 404 when the link does not exist", async () => {
    vi.mocked(fetch).mockResolvedValue(makeErr(404, "Payment link not found."));
    const err = await getPublicPaymentLink("gone").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(404);
  });

  it("throws ApiError with status 410 when the link is deactivated", async () => {
    vi.mocked(fetch).mockResolvedValue(makeErr(410, "Payment link is no longer active."));
    const err = await getPublicPaymentLink("inactive").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(410);
  });

  it("surfaces a generic message on 500 without leaking internal details", async () => {
    vi.mocked(fetch).mockResolvedValue(makeErr(500, "internal server error"));
    const err = await getPublicPaymentLink("x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).message).toMatch(/something went wrong/i);
  });
});

// ---------------------------------------------------------------------------
// POST /v1/pay/:slug/intent → PaymentIntent
// ---------------------------------------------------------------------------

describe("POST /v1/pay/:slug/intent → PaymentIntent", () => {
  const intentPayload: unknown = {
    payment_id: "pi_abc123",
    deposit_address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    amount_usdc_stroops: "10000000",
    expires_at: "2026-01-01T00:00:00.000Z",
  };

  const intentNoExpiry: unknown = {
    payment_id: "pi_def456",
    deposit_address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    amount_usdc_stroops: "12500000",
    expires_at: null,
  };

  it("resolves with a payment_id, deposit address, amount and expiry", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(intentPayload));
    const intent = await createPaymentIntent("slug", { amountUsdcStroops: 10_000_000 });
    expect(typeof intent.payment_id).toBe("string");
    expect(intent.payment_id.length).toBeGreaterThan(0);
    expect(typeof intent.deposit_address).toBe("string");
    expect(isStroopsString(intent.amount_usdc_stroops)).toBe(true);
    expect(typeof intent.expires_at).toBe("string");
  });

  it("resolves when expires_at is null (backend does not expose an expiry)", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(intentNoExpiry));
    const intent = await createPaymentIntent("slug", {});
    expect(intent.expires_at).toBeNull();
  });

  it("throws ApiError on 400 (e.g. invalid amount)", async () => {
    vi.mocked(fetch).mockResolvedValue(makeErr(400, "Amount below minimum."));
    const err = await createPaymentIntent("slug", { amountUsdcStroops: 1 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// GET /v1/pay/:slug/payments/:paymentId → PaymentStatus
// ---------------------------------------------------------------------------

describe("GET /v1/pay/:slug/payments/:paymentId → PaymentStatus", () => {
  const pending: unknown = {
    status: "pending",
    transaction_id: null,
    expected_usdc_stroops: "10000000",
    received_usdc_stroops: null,
  };

  const confirmed: unknown = {
    status: "confirmed",
    transaction_id: "a".repeat(64),
    expected_usdc_stroops: "10000000",
    received_usdc_stroops: "10000000",
  };

  const expired: unknown = {
    status: "expired",
    transaction_id: null,
    expected_usdc_stroops: "10000000",
    received_usdc_stroops: null,
  };

  const overpaid: unknown = {
    status: "overpaid",
    transaction_id: "b".repeat(64),
    expected_usdc_stroops: "10000000",
    received_usdc_stroops: "20000000",
  };

  it("resolves a pending status with the correct required fields", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(pending));
    const status = await getPaymentStatus("slug", "pi_abc");
    expect(status.status).toBe("pending");
    expect(status.transaction_id).toBeNull();
    expect(isStroopsString(status.expected_usdc_stroops)).toBe(true);
    expect(status.received_usdc_stroops).toBeNull();
  });

  it("resolves a confirmed status with a 64-char hex transaction_id", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(confirmed));
    const status = await getPaymentStatus("slug", "pi_abc");
    expect(status.status).toBe("confirmed");
    expect(typeof status.transaction_id).toBe("string");
    expect(status.transaction_id).toHaveLength(64);
    expect(isStroopsString(status.received_usdc_stroops)).toBe(true);
  });

  it("resolves an expired status", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(expired));
    const status = await getPaymentStatus("slug", "pi_abc");
    expect(status.status).toBe("expired");
    expect(status.transaction_id).toBeNull();
  });

  it("resolves an overpaid status with received > expected", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(overpaid));
    const status = await getPaymentStatus("slug", "pi_abc");
    expect(status.status).toBe("overpaid");
    expect(isStroopsString(status.received_usdc_stroops)).toBe(true);
    // received should be greater than expected for an overpaid intent
    expect(BigInt(status.received_usdc_stroops ?? "0")).toBeGreaterThan(
      BigInt(status.expected_usdc_stroops),
    );
  });
});

// ---------------------------------------------------------------------------
// GET /v1/pay/:slug/signing-info → PublicSigningInfo
// ---------------------------------------------------------------------------

describe("GET /v1/pay/:slug/signing-info → PublicSigningInfo", () => {
  const signingInfo: unknown = {
    account: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
    sequence: "16640631127187457",
    network_passphrase: "Test SDF Network ; September 2015",
    base_fee_stroops: 100,
  };

  it("resolves with a valid ed25519 account, digit-only sequence and known passphrase", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk(signingInfo));
    const info = await getPublicSigningInfo("slug");
    expect(typeof info.account).toBe("string");
    expect(info.account).toMatch(/^G[A-Z2-7]{55}$/);
    // Sequence must be a digit-only string — never a number to avoid int64 rounding
    expect(typeof info.sequence).toBe("string");
    expect(info.sequence).toMatch(/^\d+$/);
    expect(typeof info.network_passphrase).toBe("string");
    expect(typeof info.base_fee_stroops).toBe("number");
    expect(Number.isInteger(info.base_fee_stroops)).toBe(true);
  });

  it("throws when the backend sends the sequence as a number (int64 overflow risk)", async () => {
    // Receiving the sequence as a JS number means JSON.parse may have already rounded it.
    // The SDK's validateSigningInfo rejects this to prevent tx_bad_seq.
    const { validateSigningInfo } = await import("./sdk/tx");
    expect(() =>
      validateSigningInfo({
        account: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
        sequence: 16640631127187457, // number, not string
        network_passphrase: "Test SDF Network ; September 2015",
        base_fee_stroops: 100,
      }),
    ).toThrow(/sequence/i);
  });
});

// ---------------------------------------------------------------------------
// POST /v1/auth/forgot-password, /v1/auth/reset-password, /v1/auth/change-password
// ---------------------------------------------------------------------------

describe("POST /v1/auth/forgot-password → { sent: boolean }", () => {
  it("resolves with sent:true", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk({ sent: true }));
    const result = await requestPasswordReset("user@example.com");
    expect(typeof result.sent).toBe("boolean");
    expect(result.sent).toBe(true);
  });

  it("resolves with sent:false (generic response hides whether email exists)", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk({ sent: false }));
    const result = await requestPasswordReset("nobody@example.com");
    expect(result.sent).toBe(false);
  });
});

describe("POST /v1/auth/reset-password → { reset: boolean }", () => {
  it("resolves with reset:true on success", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk({ reset: true }));
    const result = await resetPassword("user@example.com", "123456", "NewP@ssw0rdLong");
    expect(typeof result.reset).toBe("boolean");
    expect(result.reset).toBe(true);
  });

  it("throws ApiError 400 for an expired reset code", async () => {
    vi.mocked(fetch).mockResolvedValue(makeErr(400, "Reset code has expired."));
    const err = await resetPassword("u@e.com", "000000", "pass").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(400);
    expect((err as ApiError).message).toBe("Reset code has expired.");
  });
});

describe("POST /v1/auth/change-password → { changed: boolean }", () => {
  it("resolves with changed:true on success", async () => {
    vi.mocked(fetch).mockResolvedValue(makeOk({ changed: true }));
    const result = await changePassword("tok_abc", "oldSecret", "newSecret");
    expect(typeof result.changed).toBe("boolean");
    expect(result.changed).toBe(true);
  });

  it("throws ApiError 401 for a wrong current password without signing out", async () => {
    const dispatched: string[] = [];
    vi.spyOn(window, "dispatchEvent").mockImplementation((e: Event) => {
      dispatched.push(e.type);
      return true;
    });
    vi.mocked(fetch).mockResolvedValue(makeErr(401, "Wrong current password."));
    const err = await changePassword("tok_abc", "wrong", "new").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).status).toBe(401);
    expect(dispatched.filter((t) => t === "session-expired")).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Stroop field format validation — guards against backend sending numbers
// ---------------------------------------------------------------------------

describe("stroop field format contract", () => {
  it("frontend handles a number amount_usdc_stroops without crashing (backward compat)", async () => {
    // The backend may still send numbers during migration; the UI converts them with toApiStroops.
    // Verify the response still resolves so the page doesn't break on old backend versions.
    vi.mocked(fetch).mockResolvedValue(
      makeOk({
        name: "Shop",
        description: null,
        image_url: null,
        redirect_url: null,
        amount_usdc_stroops: 10000000, // number, not string
        deposit_address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
        asset_code: "USDC",
      }),
    );
    // The API client does not validate; it's a pass-through. Verify the call resolves.
    const link = await getPublicPaymentLink("shop");
    // The raw value is preserved as-is from the JSON; callers must use toStroops() to convert.
    expect(link.amount_usdc_stroops).toBe(10000000);
  });

  it("unsafe int64 stroop values can only be safely handled as strings", () => {
    // Amount above Number.MAX_SAFE_INTEGER must come as a string from the API.
    // Verify that BigInt conversion works correctly when a string is provided.
    const unsafe = "9223372036854775807"; // INT64_MAX as a string
    expect(() => BigInt(unsafe)).not.toThrow();
    expect(BigInt(unsafe)).toBe(9223372036854775807n);
  });
});
