import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { requestPasswordReset, resetPassword, changePassword } from "./passwordApi";

// All tests intercept fetch; stub at the global level to avoid any real network calls.
const BASE = process.env.NEXT_PUBLIC_OCTO_API_URL ?? "http://localhost:8080";

function okResponse<T>(data: T): Response {
  return new Response(JSON.stringify({ statusCode: 200, message: "ok", data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function errorResponse(status: number, message: string): Response {
  return new Response(JSON.stringify({ statusCode: status, message, data: null }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("requestPasswordReset", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it("POSTs to /v1/auth/forgot-password with the email in the body", async () => {
    vi.mocked(fetch).mockResolvedValue(okResponse({ sent: true }));

    const result = await requestPasswordReset("user@example.com");

    expect(result).toEqual({ sent: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`${BASE}/v1/auth/forgot-password`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ email: "user@example.com" });
  });

  it("throws an ApiError on a non-2xx response", async () => {
    vi.mocked(fetch).mockResolvedValue(errorResponse(400, "Invalid email format."));
    await expect(requestPasswordReset("bad")).rejects.toThrow("Invalid email format.");
  });
});

describe("resetPassword", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it("POSTs to /v1/auth/reset-password with email, code, and new_password", async () => {
    vi.mocked(fetch).mockResolvedValue(okResponse({ reset: true }));

    const result = await resetPassword("user@example.com", "123456", "newS3cr3tP@ss!");

    expect(result).toEqual({ reset: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`${BASE}/v1/auth/reset-password`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      email: "user@example.com",
      code: "123456",
      new_password: "newS3cr3tP@ss!",
    });
  });

  it("throws when the reset code is incorrect", async () => {
    vi.mocked(fetch).mockResolvedValue(errorResponse(400, "Invalid or expired code."));
    await expect(resetPassword("u@e.com", "000000", "pass")).rejects.toThrow(
      "Invalid or expired code.",
    );
  });
});

describe("changePassword", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it("POSTs to /v1/auth/change-password with current_password and new_password", async () => {
    vi.mocked(fetch).mockResolvedValue(okResponse({ changed: true }));

    const result = await changePassword("tok_abc", "oldPassword1!", "newPassword2@");

    expect(result).toEqual({ changed: true });
    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toContain(`${BASE}/v1/auth/change-password`);
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      current_password: "oldPassword1!",
      new_password: "newPassword2@",
    });
  });

  it("sends the token as a Bearer Authorization header", async () => {
    vi.mocked(fetch).mockResolvedValue(okResponse({ changed: true }));

    await changePassword("tok_abc", "old", "new");

    const [, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    const headers = new Headers(init.headers as HeadersInit);
    expect(headers.get("authorization")).toBe("Bearer tok_abc");
  });

  it("does NOT sign the user out on a 401 (wrong current password)", async () => {
    // The API option `authFailureSignsOut: false` means a 401 must throw ApiError, not redirect.
    vi.mocked(fetch).mockResolvedValue(errorResponse(401, "Wrong password."));
    await expect(changePassword("tok_abc", "wrong", "new")).rejects.toMatchObject({
      status: 401,
    });
    // If the page had been unloaded the test would have thrown a navigation error; it stays alive.
  });
});
