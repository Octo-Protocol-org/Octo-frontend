import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { isValidEmail } from "./validation";
import {
  createPaymentIntent,
  createPaymentLink,
  getPaymentLink,
  getPaymentStatus,
  getPublicPaymentLink,
  getPublicSigningInfo,
  listRecentPaymentLinks,
  listPaymentLinkPayments,
  listPaymentLinksPage,
  isLinkClosedError,
  isPastExpiry,
  linkAvailability,
  matchesStatusFilter,
  parseExpiry,
  parseMaxPayments,
  paymentLinkListQuery,
  toDateTimeLocal,
  MAX_PAYMENTS_LIMIT,
  setPaymentLinkActive,
  submitPublicPayment,
} from "./payment-links";
import type { AuthToken, WalletId } from "./brands";
import { ApiError } from "./api";

const TOKEN = "tok_123" as AuthToken;
const WALLET_ID = "wallet_1" as WalletId;

function makeResponse(status: number, body: unknown, contentType = "application/json"): Response {
  const init: ResponseInit = { status, headers: { "content-type": contentType } };
  const bodyText = contentType === "application/json" ? JSON.stringify(body) : (body as string);
  return new Response(bodyText, init);
}

describe("isValidEmail", () => {
  it("accepts a handful of valid addresses", () => {
    expect(isValidEmail("user@example.com")).toBe(true);
    expect(isValidEmail("first.last+tag@sub.example.co.uk")).toBe(true);
    expect(isValidEmail("a_b-c@example.io")).toBe(true);
  });

  it("accepts valid addresses with surrounding whitespace", () => {
    expect(isValidEmail("  user@example.com  ")).toBe(true);
    expect(isValidEmail("\tuser@example.com\n")).toBe(true);
  });

  it("rejects addresses missing a dot in the domain", () => {
    expect(isValidEmail("a@b")).toBe(false);
    expect(isValidEmail("user@localhost")).toBe(false);
  });

  it("rejects addresses missing a local part or domain", () => {
    expect(isValidEmail("@example.com")).toBe(false);
    expect(isValidEmail("user@")).toBe(false);
    expect(isValidEmail("user@.com")).toBe(false);
    expect(isValidEmail("user@example.")).toBe(false);
  });

  it("rejects addresses containing whitespace or multiple @", () => {
    expect(isValidEmail("user name@example.com")).toBe(false);
    expect(isValidEmail("user@exa mple.com")).toBe(false);
    expect(isValidEmail("user@@example.com")).toBe(false);
    expect(isValidEmail("user@example@com")).toBe(false);
  });

  it("rejects empty and whitespace-only input", () => {
    expect(isValidEmail("")).toBe(false);
    expect(isValidEmail("   ")).toBe(false);
  });
});

describe("payment-links path encoding", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function lastUrl(): string {
    const [url] = vi.mocked(fetch).mock.calls[vi.mocked(fetch).mock.calls.length - 1] as [
      string,
    ];
    return url;
  }

  it("encodes a slash in a public link slug", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await getPublicPaymentLink("a/b");
    expect(lastUrl()).toContain("/v1/pay/a%2Fb");
  });

  // `%2E%2E` is still a dot-segment to URL parsers, so a bare `..` is refused before any request.
  it("refuses a dot-dot public link slug without making a request", async () => {
    await expect(getPublicPaymentLink("..")).rejects.toThrow("Invalid request path.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("encodes slash and dot-dot in a wallet-scoped link id", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await getPaymentLink(TOKEN, WALLET_ID, "../x");
    expect(lastUrl()).toContain("/v1/wallets/wallet_1/payment-links/..%2Fx");
  });

  it("encodes slash and dot-dot in a payment id", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await getPaymentStatus("slug", "../pay");
    expect(lastUrl()).toContain("/v1/pay/slug/payments/..%2Fpay");
  });

  it("encodes slash and dot-dot in submitPublicPayment", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await submitPublicPayment("s", "xdr", "../pay");
    expect(lastUrl()).toContain("/v1/pay/s/submit-signed");
    expect(lastUrl()).not.toContain("/v1/pay/s/../pay");
  });

  it("encodes slash and dot-dot in createPaymentIntent", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await createPaymentIntent("a/b", {});
    expect(lastUrl()).toContain("/v1/pay/a%2Fb/intent");
  });

  it("encodes slash and dot-dot in signing-info account query", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await getPublicSigningInfo("s", "a/b");
    expect(lastUrl()).toContain("/v1/pay/s/signing-info?account=a%2Fb");
  });

  it("encodes slash and dot-dot in wallet id for listPaymentLinksPage", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: { data: [] } }));
    await listPaymentLinksPage(TOKEN, "../w" as WalletId);
    expect(lastUrl()).toContain("/v1/wallets/..%2Fw/payment-links");
  });

  it("encodes slash and dot-dot in wallet id for listRecentPaymentLinks", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: { data: [] } }));
    await listRecentPaymentLinks(TOKEN, "../w" as WalletId);
    expect(lastUrl()).toContain("/v1/wallets/..%2Fw/payment-links");
  });

  it("encodes slash and dot-dot in wallet id for createPaymentLink", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await createPaymentLink(TOKEN, "../w" as WalletId, { name: "n" });
    expect(lastUrl()).toContain("/v1/wallets/..%2Fw/payment-links");
  });

  it("encodes slash and dot-dot in wallet id for setPaymentLinkActive", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await setPaymentLinkActive(TOKEN, "../w" as WalletId, "l", true);
    expect(lastUrl()).toContain("/v1/wallets/..%2Fw/payment-links/l");
  });

  it("encodes slash and dot-dot in wallet id and link id for listPaymentLinkPayments", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: { data: [] } }));
    await listPaymentLinkPayments(TOKEN, "../w" as WalletId, "../l");
    expect(lastUrl()).toContain("/v1/wallets/..%2Fw/payment-links/..%2Fl/payments");
  });
});

describe("payment link list filters", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("omits filters that are unset or 'all'", () => {
    expect(paymentLinkListQuery()).toBe("");
    expect(paymentLinkListQuery({ status: "all", search: "   " })).toBe("");
  });

  it("keeps status and search alongside the page cursor, so they survive pagination", () => {
    const params = new URLSearchParams(
      paymentLinkListQuery({ before: "cur_2", limit: 20, status: "inactive", search: " Coffee " }).slice(1),
    );
    expect(params.get("before")).toBe("cur_2");
    expect(params.get("limit")).toBe("20");
    expect(params.get("status")).toBe("inactive");
    expect(params.get("q")).toBe("Coffee");
  });

  it("encodes search text so it cannot add or override query parameters", () => {
    const params = new URLSearchParams(paymentLinkListQuery({ search: "a&status=active#x" }).slice(1));
    expect(params.get("q")).toBe("a&status=active#x");
    expect(params.has("status")).toBe(false);
  });

  it("caps the search term length", () => {
    const params = new URLSearchParams(paymentLinkListQuery({ search: "x".repeat(500) }).slice(1));
    expect(params.get("q")).toHaveLength(100);
  });

  it("sends the filters on the list request", async () => {
    vi.mocked(fetch).mockResolvedValue(
      makeResponse(200, { statusCode: 200, message: "ok", data: { data: [], next_cursor: null } }),
    );
    await listPaymentLinksPage(TOKEN, WALLET_ID, { before: "c1", status: "active", search: "tee" });
    const [url] = vi.mocked(fetch).mock.calls[0] as [string];
    expect(url).toContain("/v1/wallets/wallet_1/payment-links?");
    expect(url).toContain("before=c1");
    expect(url).toContain("status=active");
    expect(url).toContain("q=tee");
  });

  it("matches links against a status filter", () => {
    expect(matchesStatusFilter({ active: true }, "all")).toBe(true);
    expect(matchesStatusFilter({ active: true }, "active")).toBe(true);
    expect(matchesStatusFilter({ active: false }, "active")).toBe(false);
    expect(matchesStatusFilter({ active: false }, "inactive")).toBe(true);
  });
});

describe("payment link expiry and usage limits", () => {
  const NOW = Date.parse("2026-06-01T12:00:00Z");

  it("treats only a valid past timestamp as expired", () => {
    expect(isPastExpiry(null, NOW)).toBe(false);
    expect(isPastExpiry("not a date", NOW)).toBe(false);
    expect(isPastExpiry("2026-06-01T11:59:59Z", NOW)).toBe(true);
    expect(isPastExpiry("2026-06-01T12:00:01Z", NOW)).toBe(false);
  });

  it("derives availability, with inactive taking priority", () => {
    const base = { active: true, expires_at: null, max_payments: null, payment_count: 0 };
    expect(linkAvailability(base, NOW)).toBe("active");
    expect(linkAvailability({ ...base, active: false, expires_at: "2020-01-01T00:00:00Z" }, NOW)).toBe("inactive");
    expect(linkAvailability({ ...base, expires_at: "2020-01-01T00:00:00Z" }, NOW)).toBe("expired");
    expect(linkAvailability({ ...base, max_payments: 3, payment_count: 3 }, NOW)).toBe("used_up");
    expect(linkAvailability({ ...base, max_payments: 3, payment_count: 2 }, NOW)).toBe("active");
  });

  it("parses maximum uses", () => {
    expect(parseMaxPayments("")).toEqual({ value: null });
    expect(parseMaxPayments(" 5 ")).toEqual({ value: 5 });
    for (const bad of ["0", "-1", "1.5", "1e3", "abc", String(MAX_PAYMENTS_LIMIT + 1)]) {
      expect(parseMaxPayments(bad)).toHaveProperty("error");
    }
  });

  it("parses an expiry that must be in the future", () => {
    expect(parseExpiry("", NOW)).toEqual({ value: null });
    expect(parseExpiry("garbage", NOW)).toHaveProperty("error");
    expect(parseExpiry("2020-01-01T00:00", NOW)).toHaveProperty("error");
    const future = parseExpiry("2030-01-01T09:30", NOW);
    expect(future).toEqual({ value: new Date("2030-01-01T09:30").toISOString() });
  });

  it("round-trips an ISO time through the datetime-local format", () => {
    const local = toDateTimeLocal(new Date("2030-01-01T09:30").toISOString());
    expect(local).toBe("2030-01-01T09:30");
    expect(toDateTimeLocal(null)).toBe("");
    expect(toDateTimeLocal("nope")).toBe("");
  });

  it("recognises only 410 as a closed link", () => {
    expect(isLinkClosedError(new ApiError("gone", 410))).toBe(true);
    expect(isLinkClosedError(new ApiError("missing", 404))).toBe(false);
    expect(isLinkClosedError(new Error("x"))).toBe(false);
  });
});

describe("createPaymentLink limits", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function lastBody(): Record<string, unknown> {
    const [, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    return JSON.parse(init.body as string);
  }

  it("omits expiry and usage limit when unset", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await createPaymentLink(TOKEN, WALLET_ID, { name: "n", expiresAt: null, maxPayments: null });
    expect(lastBody()).not.toHaveProperty("expires_at");
    expect(lastBody()).not.toHaveProperty("max_payments");
  });

  it("sends expiry and usage limit when set", async () => {
    vi.mocked(fetch).mockResolvedValue(makeResponse(200, { statusCode: 200, message: "ok", data: {} }));
    await createPaymentLink(TOKEN, WALLET_ID, { name: "n", expiresAt: "2030-01-01T00:00:00.000Z", maxPayments: 10 });
    expect(lastBody()).toMatchObject({ expires_at: "2030-01-01T00:00:00.000Z", max_payments: 10 });
  });
});
