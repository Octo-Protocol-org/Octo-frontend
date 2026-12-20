// Runner-agnostic MSW handlers: no Vitest imports, so Playwright (msw/browser) can reuse them.
import { http, HttpResponse } from "msw";
import { API_URL } from "@/lib/api";

/** Absolute URL for an API path, matching what `apiFetch` requests. */
export function apiUrl(path: string): string {
  return `${API_URL}${path}`;
}

/** A success response wrapped in the backend's `{ statusCode, message, data }` envelope. */
export function envelope<T>(data: T, status = 200) {
  return HttpResponse.json({ statusCode: status, message: "ok", data }, { status });
}

/** An error response in the backend envelope, with an optional header set (e.g. Retry-After). */
export function envelopeError(
  status: number,
  message: string,
  headers?: Record<string, string>,
) {
  return HttpResponse.json({ statusCode: status, message, data: null }, { status, headers });
}

export const fixtures = {
  wallet: {
    id: "wallet_1",
    network: "testnet",
    address: "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H",
    custody: "non_custodial",
    label: "Main",
    description: null,
  },
  balance: { balance: "100.0000000", asset_type: "native" },
  address: {
    id: "addr_1",
    customer_ref: "cust-1",
    muxed_address: "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAAGZFQ",
    base_address: "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H",
    memo_id: "1",
    metadata: null,
    received_stroops: "0",
  },
  transaction: {
    id: "tx_1",
    direction: "deposit",
    address_id: "addr_1",
    asset_code: "native",
    asset_issuer: null,
    amount_stroops: "10000000",
    source_account: null,
    destination_account: null,
    stellar_tx_hash: null,
    status: "confirmed",
    ledger: 1,
    memo_id: null,
    created_at: "2026-01-01T00:00:00Z",
  },
};

/** Happy-path defaults for the main wallet endpoints; override per test with `server.use(...)`. */
export const handlers = [
  http.get(apiUrl("/v1/wallets"), () => envelope({ data: [fixtures.wallet], next_cursor: null })),
  http.get(apiUrl("/v1/wallets/:id"), () => envelope(fixtures.wallet)),
  http.get(apiUrl("/v1/wallets/:id/balances"), () => envelope([fixtures.balance])),
  http.get(apiUrl("/v1/wallets/:id/addresses"), () =>
    envelope({ data: [fixtures.address], next_cursor: null }),
  ),
  http.get(apiUrl("/v1/wallets/:id/transactions"), () =>
    envelope({ data: [fixtures.transaction], next_cursor: null }),
  ),
  http.get(apiUrl("/v1/wallets/:id/whitelist/config"), () => envelope({ enabled: false })),
  http.get(apiUrl("/v1/wallets/:id/whitelist"), () => envelope([])),
];
