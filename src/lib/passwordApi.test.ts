// @vitest-environment happy-dom
/**
 * Tests for passwordApi.ts — requestPasswordReset, resetPassword, changePassword.
 *
 * All network calls are intercepted via a global fetch stub so no server is required.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  MIN_ACCOUNT_PASSWORD_LENGTH,
  requestPasswordReset,
  resetPassword,
  changePassword,
} from "./passwordApi";
import { ApiError } from "./api";

const BASE = process.env.NEXT_PUBLIC_OCTO_API_URL ?? "http://localhost:8080";

function ok<T>(data: T): Response {
  return new Response(JSON.stringify({ statusCode: 200, message: "ok", data }), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function err(status: number, message: string): Response {
  return new Response(JSON.stringify({ statusCode: status, message, data: null }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("MIN_ACCOUNT_PASSWORD_LENGTH", () => {
  it("is at least 8", () => {
    expect(MIN_ACCOUNT_PASSWORD_LENGTH).toBeGreaterThanOrEqual(8);
  });
});

describe("requestPasswordReset", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("POSTs to /v1/auth/forgot-password with the email in the body", async () => {
    vi.mocked(fetch).mockResolvedValue(ok({ sent: true }));
    const result = await requestPasswordReset("user@example.com");
    expect(result).toEqual({ sent: true });

    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/v1/auth/forgot-password`);
    expect((init as RequestInit & { method: string }).method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ email: "user@example.com" });
  });

  it("resolves with { sent: false } when the server returns that value", async () => {
    vi.mocked(fetch).mockResolvedValue(ok({ sent: false }));
    const result = await requestPasswordReset("nobody@example.com");
    expect(result.sent).toBe(false);
  });

  it("throws ApiError on a 4xx response", async () => {
    vi.mocked(fetch).mockResolvedValue(err(400, "Invalid email format."));
    await expect(requestPasswordReset("bad")).rejects.toThrow(ApiError);
  });
});

describe("resetPassword", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("POSTs email, code and new_password to /v1/auth/reset-password", async () => {
    vi.mocked(fetch).mockResolvedValue(ok({ reset: true }));
    const result = await resetPassword("user@example.com", "123456", "NewP@ssw0rdLong");
    expect(result).toEqual({ reset: true });

    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/v1/auth/reset-password`);
    expect(JSON.parse(init.body as string)).toEqual({
      email: "user@example.com",
      code: "123456",
      new_password: "NewP@ssw0rdLong",
    });
  });

  it("throws ApiError with the server message when the code is wrong (400)", async () => {
    vi.mocked(fetch).mockResolvedValue(err(400, "Invalid or expired reset code."));
    const caught = await resetPassword("u@e.com", "bad", "pass").catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).message).toBe("Invalid or expired reset code.");
    expect((caught as ApiError).status).toBe(400);
  });

  it("throws ApiError on a 5xx with a generic message", async () => {
    vi.mocked(fetch).mockResolvedValue(err(500, "internal"));
    const caught = await resetPassword("u@e.com", "c", "p").catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).message).toMatch(/something went wrong/i);
  });
});

describe("changePassword", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });

  it("POSTs current_password and new_password to /v1/auth/change-password with Bearer token", async () => {
    vi.mocked(fetch).mockResolvedValue(ok({ changed: true }));
    const result = await changePassword("tok_abc", "oldSecret", "newSecret");
    expect(result).toEqual({ changed: true });

    const [url, init] = vi.mocked(fetch).mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${BASE}/v1/auth/change-password`);
    expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer tok_abc");
    expect(JSON.parse(init.body as string)).toEqual({
      current_password: "oldSecret",
      new_password: "newSecret",
    });
  });

  it("does NOT dispatch session-expired on a 401 (wrong current password must not sign out)", async () => {
    // changePassword sets authFailureSignsOut: false — a wrong password should never trigger logout.
    const dispatched: Event[] = [];
    vi.spyOn(window, "dispatchEvent").mockImplementation((e: Event) => {
      dispatched.push(e);
      return true;
    });
    vi.mocked(fetch).mockResolvedValue(err(401, "Wrong current password."));

    const caught = await changePassword("tok_abc", "wrong", "new").catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(401);
    // No session-expired event should be dispatched.
    expect(dispatched.filter((e) => e.type === "session-expired")).toHaveLength(0);
  });

  it("throws ApiError with the server message on a 403", async () => {
    vi.mocked(fetch).mockResolvedValue(err(403, "Forbidden."));
    const caught = await changePassword("tok", "old", "new").catch((e: unknown) => e);
    expect(caught).toBeInstanceOf(ApiError);
    expect((caught as ApiError).status).toBe(403);
  });
});
