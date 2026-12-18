/**
 * Recorded API fixtures used in contract tests.
 *
 * These represent the minimum set of valid response shapes the backend must produce.
 * When the backend schema changes, update both the fixture and the schema together — a fixture
 * that no longer matches the schema is a contract break that must be resolved before merging.
 *
 * To regenerate these from a live environment, run:
 *   node scripts/generate-api-types.mjs
 */

export const walletFixture = {
  id: "wal_01hwq5t3n8b2m6p7q9",
  network: "stellar",
  address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  custody: "self",
  label: "Main wallet",
  description: null,
};

export const balanceFixture = {
  balance: "10.0000000",
  asset_type: "credit_alphanum4",
  asset_code: "USDC",
  asset_issuer: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
};

export const addressFixture = {
  id: "addr_01hwq5t3n8b2m6p7q9",
  customer_ref: "cust_abc123",
  muxed_address: "MA7QYNF7SOWQ3GLR2BGMZEHXR3LCFKP3SBAEWBJN43A2FRK5R6R7MCQE6OR3AAAA",
  base_address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  memo_id: "12345",
  metadata: { tag: "vip" },
  received_stroops: "0",
};

export const paymentLinkFixture = {
  id: "link_01hwq5t3n8b2m6p7q9",
  slug: "coffee",
  name: "Buy me a coffee",
  description: "Support my work",
  image_url: null,
  redirect_url: null,
  amount_usdc_stroops: "50000000",
  active: true,
  collected_usdc_stroops: "150000000",
  created_at: "2024-01-15T10:00:00Z",
  url: "https://app.octo.dev/pay/coffee",
};

export const flexiblePaymentLinkFixture = {
  id: "link_02hwq5t3n8b2m6p7q9",
  slug: "donate",
  name: "Donation",
  description: null,
  image_url: null,
  redirect_url: "https://merchant.example/thanks",
  amount_usdc_stroops: null,
  active: true,
  collected_usdc_stroops: "0",
  created_at: "2024-01-15T10:00:00Z",
  url: "https://app.octo.dev/pay/donate",
};

export const paymentIntentFixture = {
  payment_id: "pi_01hwq5t3n8b2m6p7q9",
  deposit_address: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  amount_usdc_stroops: "50000000",
  expires_at: "2024-01-15T10:30:00Z",
};

export const paymentStatusFixtures = {
  pending: {
    status: "pending" as const,
    transaction_id: null,
    expected_usdc_stroops: "50000000",
    received_usdc_stroops: null,
  },
  confirmed: {
    status: "confirmed" as const,
    transaction_id: "a".repeat(64),
    expected_usdc_stroops: "50000000",
    received_usdc_stroops: "50000000",
  },
  expired: {
    status: "expired" as const,
    transaction_id: null,
    expected_usdc_stroops: "50000000",
    received_usdc_stroops: null,
  },
  underpaid: {
    status: "underpaid" as const,
    transaction_id: "b".repeat(64),
    expected_usdc_stroops: "50000000",
    received_usdc_stroops: "10000000",
  },
  overpaid: {
    status: "overpaid" as const,
    transaction_id: "c".repeat(64),
    expected_usdc_stroops: "50000000",
    received_usdc_stroops: "60000000",
  },
};

export const publicPaymentLinkFixture = {
  id: "link_01hwq5t3n8b2m6p7q9",
  slug: "coffee",
  name: "Buy me a coffee",
  description: null,
  image_url: null,
  redirect_url: null,
  amount_usdc_stroops: "50000000",
  min_amount_usdc_stroops: null,
  max_amount_usdc_stroops: null,
  active: true,
};

export const publicSigningInfoFixture = {
  account: "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  sequence: "0",
  network_passphrase: "Test SDF Network ; September 2015",
  base_fee_stroops: 100,
};

export const submitPaymentResultFixtures = {
  confirmed: {
    status: "confirmed" as const,
    stellar_tx_hash: "d".repeat(64),
    detail: null,
  },
  failed: {
    status: "failed" as const,
    stellar_tx_hash: null,
    detail: "tx_too_late",
  },
};
