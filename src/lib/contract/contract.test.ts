/**
 * Contract tests: validate recorded API fixtures against Zod schemas.
 *
 * A failure here means the frontend's type assumptions no longer match the backend's wire
 * format. Fix by either updating the fixture (backend changed intentionally) or filing a bug
 * (backend regressed). These tests run in CI via `pnpm test:coverage`.
 *
 * See also: scripts/generate-api-types.mjs for the type-generation flow (issue #890).
 */
import { describe, it, expect } from "vitest";
import {
  WalletViewSchema,
  BalanceSchema,
  AddressSchema,
  PaymentLinkSchema,
  PaymentIntentSchema,
  PaymentStatusSchema,
  PublicPaymentLinkSchema,
  PublicSigningInfoSchema,
  SubmitPaymentResultSchema,
} from "./schemas";
import {
  walletFixture,
  balanceFixture,
  addressFixture,
  paymentLinkFixture,
  flexiblePaymentLinkFixture,
  paymentIntentFixture,
  paymentStatusFixtures,
  publicPaymentLinkFixture,
  publicSigningInfoFixture,
  submitPaymentResultFixtures,
} from "./fixtures";

// Helper: a schema parse failure should surface a readable error in test output.
function assertValid<T>(schema: { safeParse: (v: unknown) => { success: boolean; error?: { message: string } } }, value: T) {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`Contract violation: ${result.error?.message}`);
  }
}

describe("Wallet contract", () => {
  it("WalletView fixture satisfies the schema", () => {
    assertValid(WalletViewSchema, walletFixture);
  });

  it("Balance fixture satisfies the schema", () => {
    assertValid(BalanceSchema, balanceFixture);
  });

  it("Address fixture satisfies the schema", () => {
    assertValid(AddressSchema, addressFixture);
  });

  it("WalletView rejects missing required fields", () => {
    const { id: _, ...missing } = walletFixture;
    expect(WalletViewSchema.safeParse(missing).success).toBe(false);
  });

  it("Address rejects a stroop value that is not a plain integer string", () => {
    expect(
      AddressSchema.safeParse({ ...addressFixture, received_stroops: "1.5" }).success,
    ).toBe(false);
    expect(
      AddressSchema.safeParse({ ...addressFixture, received_stroops: 100 }).success,
    ).toBe(false);
  });
});

describe("Payment link contract", () => {
  it("fixed-amount PaymentLink fixture satisfies the schema", () => {
    assertValid(PaymentLinkSchema, paymentLinkFixture);
  });

  it("flexible PaymentLink (null amount) satisfies the schema", () => {
    assertValid(PaymentLinkSchema, flexiblePaymentLinkFixture);
  });

  it("PaymentLink rejects a non-URL in the url field", () => {
    expect(
      PaymentLinkSchema.safeParse({ ...paymentLinkFixture, url: "not-a-url" }).success,
    ).toBe(false);
  });

  it("PaymentLink rejects a non-ISO created_at date", () => {
    expect(
      PaymentLinkSchema.safeParse({ ...paymentLinkFixture, created_at: "Jan 15 2024" }).success,
    ).toBe(false);
  });

  it("PaymentIntent fixture satisfies the schema", () => {
    assertValid(PaymentIntentSchema, paymentIntentFixture);
  });

  it("PaymentIntent without expires_at satisfies the schema", () => {
    const { expires_at: _, ...noExpiry } = paymentIntentFixture;
    assertValid(PaymentIntentSchema, noExpiry);
  });
});

describe("Payment status contract", () => {
  for (const [name, fixture] of Object.entries(paymentStatusFixtures)) {
    it(`${name} PaymentStatus satisfies the schema`, () => {
      assertValid(PaymentStatusSchema, fixture);
    });
  }

  it("PaymentStatus rejects an unknown status string", () => {
    expect(
      PaymentStatusSchema.safeParse({
        ...paymentStatusFixtures.pending,
        status: "refunded",
      }).success,
    ).toBe(false);
  });
});

describe("Public checkout contract", () => {
  it("PublicPaymentLink fixture satisfies the schema", () => {
    assertValid(PublicPaymentLinkSchema, publicPaymentLinkFixture);
  });

  it("PublicSigningInfo fixture satisfies the schema", () => {
    assertValid(PublicSigningInfoSchema, publicSigningInfoFixture);
  });

  it("PublicSigningInfo rejects a non-integer sequence", () => {
    expect(
      PublicSigningInfoSchema.safeParse({
        ...publicSigningInfoFixture,
        sequence: "42.5",
      }).success,
    ).toBe(false);
  });

  it("PublicSigningInfo rejects a zero base_fee_stroops", () => {
    expect(
      PublicSigningInfoSchema.safeParse({
        ...publicSigningInfoFixture,
        base_fee_stroops: 0,
      }).success,
    ).toBe(false);
  });
});

describe("Submit payment result contract", () => {
  it("confirmed result satisfies the schema", () => {
    assertValid(SubmitPaymentResultSchema, submitPaymentResultFixtures.confirmed);
  });

  it("failed result satisfies the schema", () => {
    assertValid(SubmitPaymentResultSchema, submitPaymentResultFixtures.failed);
  });

  it("rejects unknown status values", () => {
    expect(
      SubmitPaymentResultSchema.safeParse({
        ...submitPaymentResultFixtures.confirmed,
        status: "pending",
      }).success,
    ).toBe(false);
  });
});
