import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { updatePaymentLink } from "./paymentLinkEditApi";
import type { AuthToken, WalletId } from "./brands";

function okResponse() {
  return new Response(JSON.stringify({ statusCode: 200, message: "ok", data: {} }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function lastBody(): Record<string, unknown> {
  const [, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
  return JSON.parse(init.body as string);
}

describe("updatePaymentLink limits", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(okResponse()));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("leaves expiry and usage limit untouched when not edited", async () => {
    await updatePaymentLink("t" as AuthToken, "w" as WalletId, "l", { name: "n" });
    expect(lastBody()).not.toHaveProperty("expires_at");
    expect(lastBody()).not.toHaveProperty("max_payments");
  });

  it("sends null to clear an edited limit", async () => {
    await updatePaymentLink("t" as AuthToken, "w" as WalletId, "l", { name: "n", expiresAt: null, maxPayments: null });
    expect(lastBody()).toMatchObject({ expires_at: null, max_payments: null });
  });
});
