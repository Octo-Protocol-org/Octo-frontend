/**
 * Thin client for the octo REST API.
 *
 * All responses use the envelope `{ statusCode, message, data }`. `apiFetch` unwraps `data` on
 * success and throws an `ApiError` carrying the server message on failure.
 */

export const API_URL =
  process.env.NEXT_PUBLIC_OCTO_API_URL ?? "http://localhost:8080";

/** Default request timeout; long-running callers may override it explicitly. */
const DEFAULT_TIMEOUT_MS = 20_000;

/** Statuses that indicate a transient edge/gateway failure worth one retry on idempotent reads. */
const RETRYABLE_STATUSES = new Set([502, 503, 504]);

/** Base backoff for the single GET retry; jitter is added on top. */
const RETRY_BASE_DELAY_MS = 150;

/** Resolve after `ms`, rejecting promptly if `signal` aborts first. */
function delay(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export class ApiError extends Error {
  status: number;
  /** Seconds to wait before retrying, parsed from a 429 `Retry-After` header when present. */
  retryAfterSeconds?: number;
  /** Opaque request id for correlating with server logs. */
  requestId?: string;
  /** Machine-readable error code from the response envelope, when present. */
  code?: string;
  constructor(
    message: string,
    status: number,
    retryAfterSeconds?: number,
    requestId?: string,
    code?: string,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    if (retryAfterSeconds !== undefined) this.retryAfterSeconds = retryAfterSeconds;
    if (requestId !== undefined) this.requestId = requestId;
    if (code !== undefined) this.code = code;
  }
}

/** Generate an opaque, non-secret request id for log correlation. */
function generateRequestId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** True when the browser reports that it is offline. */
function isOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

/** Friendly message for network-level failures (offline, DNS, connection refused). */
const OFFLINE_MESSAGE = "You appear to be offline. Check your connection and try again.";

/** Map a fetch-level failure to a user-facing ApiError, never surfacing raw `Failed to fetch`. */
function networkError(err: unknown, requestId: string): ApiError {
  if (err instanceof DOMException && err.name === "TimeoutError") {
    return new ApiError(
      "Request timed out. Check your connection and try again.",
      0,
      undefined,
      requestId,
      "TIMEOUT",
    );
  }
  if (err instanceof TypeError || isOffline()) {
    return new ApiError(OFFLINE_MESSAGE, 0, undefined, requestId, "OFFLINE");
  }
  return new ApiError(
    "Could not reach the server. Check your connection and try again.",
    0,
    undefined,
    requestId,
    "NETWORK_ERROR",
  );
}

/** Retry the given request once the browser reports it is back online. */
function retryWhenOnline(run: () => void): void {
  if (typeof window === "undefined") return;
  const onOnline = () => {
    window.removeEventListener("online", onOnline);
    run();
  };
  window.addEventListener("online", onOnline, { once: true });
}
=======

/**
 * Parse a `Retry-After` header into a positive number of seconds.
 *
 * Accepts both delta-seconds (`"120"`) and HTTP-date forms (`"Wed, 21 Oct 2015 07:28:00 GMT"`).
 * Returns `undefined` when the header is missing or unparseable.
 */
function parseRetryAfter(header: string | null): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (!trimmed) return undefined;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const seconds = Number(trimmed);
    return Number.isFinite(seconds) ? Math.max(1, Math.ceil(seconds)) : undefined;
  }
  const dateMs = Date.parse(trimmed);
  if (Number.isNaN(dateMs)) return undefined;
  const seconds = Math.ceil((dateMs - Date.now()) / 1000);
  return Math.max(1, seconds);
}

/** The message of an error, or null when the value is not an Error. For callers that choose their own fallback. */
export function errorText(err: unknown): string | null {
  return err instanceof Error ? err.message : null;
}

/** Convert an unknown thrown value into a user-facing message; prefers ApiError, falls back to Error.message, then the caller's fallback. */
export function errorMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

type Envelope<T> = {
  statusCode: number;
  message: string;
  data: T;
  code?: string;
};

/**
 * Tagged template that URL-encodes every interpolated value, so dynamic path segments can't
 * inject `/`, `..`, `?` or `#` and change the request path.
 */
export function path(
  strings: TemplateStringsArray,
  ...values: Array<string | number>
): string {
  return strings.reduce(
    (acc, str, i) =>
      i === 0 ? str : `${acc}${encodeURIComponent(String(values[i - 1]))}${str}`,
    "",
  );
}

/** Combine signals without relying on AbortSignal.any, which older browsers lack. */
function anySignal(signals: AbortSignal[]): AbortSignal {
  if (typeof AbortSignal.any === "function") return AbortSignal.any(signals);
  const controller = new AbortController();
  const forward = (source: AbortSignal) => {
    if (source.aborted) {
      controller.abort(source.reason);
      return;
    }
    const onAbort = () => {
      source.removeEventListener("abort", onAbort);
      controller.abort(source.reason);
    };
    source.addEventListener("abort", onAbort, { once: true });
  };
  signals.forEach(forward);
  return controller.signal;
}

/** Build a timeout signal with the same TimeoutError reason as AbortSignal.timeout. */
function timeoutSignal(ms: number): AbortSignal {
  if (typeof AbortSignal.timeout === "function") return AbortSignal.timeout(ms);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new DOMException("signal timed out", "TimeoutError")), ms);
  controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
  return controller.signal;
}

/** True when a path has a `.`/`..` segment (raw or %2E-encoded), which URL parsing would resolve away. */
export function hasDotSegment(requestPath: string): boolean {
  const pathname = requestPath.split(/[?#]/, 1)[0] ?? "";
  return pathname.split("/").some((seg) => /^(\.|%2e){1,2}$/i.test(seg));
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & {
    token?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
    /**
     * Whether a 401 on this authenticated request means the session has expired.
     *
     * Defaults to `true`. Pass `false` for endpoints that verify a secret as part of the
     * request (e.g. `changePassword`, `disableTotp`): a wrong secret commonly answers 401,
     * and treating that as expiry would sign the user out and wipe local backups.
     */
    authFailureSignsOut?: boolean;
    /**
     * Retry idempotent GET requests once on network failure or 502/503/504.
     *
     * Defaults to `true`. Mutations (POST/PUT/PATCH/DELETE) never retry regardless of this flag.
     */
    retry?: boolean;
  } = {},
): Promise<T> {
  // An id like `..` would otherwise re-target the request at a different endpoint.
  if (hasDotSegment(path)) throw new ApiError("Invalid request path.", 400);
  const {
    token,
    signal: callerSignal,
    headers,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    authFailureSignsOut = true,
    retry = true,
    ...rest
  } = options;

  const requestId = generateRequestId();
  const method = (rest.method ?? "GET").toUpperCase();
  const canRetry = retry && method === "GET";
  const requestHeaders = {
    ...(rest.body !== undefined ? { "content-type": "application/json" } : {}),
    ...(token ? { authorization: `Bearer ${token}` } : {}),
    "x-request-id": requestId,
    ...headers,
  };

  const attempt = async (): Promise<Response> => {
    // Combine caller signal with a hard timeout so hung connections don't spin forever.
    const timeout = timeoutSignal(timeoutMs);
    const combined = callerSignal
      ? anySignal([callerSignal, timeout])
      : timeout;
    return fetch(`${API_URL}${path}`, {
      ...rest,
      signal: combined,
      headers: requestHeaders,
    });
  };

  let res: Response;
  try {
    res = await attempt();
  } catch (err) {
    // Let callers handle intentional cancellations.
    if (err instanceof DOMException && err.name === "AbortError") throw err;
    if (!canRetry || callerSignal?.aborted) {
      const apiErr = networkError(err, requestId);
      if (apiErr.code === "OFFLINE") retryWhenOnline(() => void attempt().catch(() => {}));
      throw apiErr;
    }
    // Network failure on an idempotent read: wait a short jittered delay, then retry once.
    await delay(RETRY_BASE_DELAY_MS + Math.random() * RETRY_BASE_DELAY_MS, callerSignal);
    try {
      res = await attempt();
    } catch (retryErr) {
      if (retryErr instanceof DOMException && retryErr.name === "AbortError") throw retryErr;
      const apiErr = networkError(retryErr, requestId);
      if (apiErr.code === "OFFLINE") retryWhenOnline(() => void attempt().catch(() => {}));
      throw apiErr;
    }
  }

  if (canRetry && RETRYABLE_STATUSES.has(res.status) && !callerSignal?.aborted) {
    await delay(RETRY_BASE_DELAY_MS + Math.random() * RETRY_BASE_DELAY_MS, callerSignal);
    try {
      res = await attempt();
    } catch (retryErr) {
      if (retryErr instanceof DOMException && retryErr.name === "AbortError") throw retryErr;
      const apiErr = networkError(retryErr, requestId);
      if (apiErr.code === "OFFLINE") retryWhenOnline(() => void attempt().catch(() => {}));
      throw apiErr;
    }
  }

  const responseRequestId = res.headers.get("x-request-id") ?? requestId;

  // 204 No Content — no body to parse; resolve with undefined.
  if (res.status === 204) {
    return undefined as T;
  }

  let body: Envelope<T> | null = null;
  try {
    body = (await res.json()) as Envelope<T>;
  } catch {
    // Non-JSON response body.
  }

  if (!res.ok) {
    // On 401 for authenticated requests, broadcast a session-expired event so useAuth can
    // redirect once regardless of how many concurrent requests are in-flight. Callers that
    // verify a secret opt out, since a wrong secret also answers 401.
    if (res.status === 401 && token && authFailureSignsOut) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("session-expired"));
      }
    }

    // The backend's 500 message is a generic "internal server error" with no actionable detail —
    // swap in something a user can actually act on rather than surfacing that verbatim.
    const message =
      res.status >= 500
        ? `Something went wrong on our end. Please try again in a moment. (Request ID: ${responseRequestId})`
        : body?.message ?? `Request failed (${res.status})`;
    const retryAfterSeconds =
      res.status === 429 ? parseRetryAfter(res.headers.get("retry-after")) : undefined;
    throw new ApiError(
      message,
      res.status,
      retryAfterSeconds,
      res.status >= 500 ? responseRequestId : undefined,
      body?.code,
    );
  }

  // Unexpected non-JSON body on a successful response.
  if (body === null) {
    throw new ApiError(
      `Unexpected response from server (status ${res.status}, no JSON body).`,
      res.status,
      undefined,
      res.status >= 500 ? responseRequestId : undefined,
    );
  }

  // The envelope can carry an error status inside a 2xx response; treat it the same way as a
  // non-2xx failure so callers only ever see one error path.
  if (typeof body.statusCode === "number" && body.statusCode >= 400) {
    const message =
      body.statusCode >= 500
        ? `Something went wrong on our end. Please try again in a moment. (Request ID: ${responseRequestId})`
        : body.message || `Request failed (${body.statusCode})`;
    throw new ApiError(
      message,
      body.statusCode,
      undefined,
      body.statusCode >= 500 ? responseRequestId : undefined,
      body.code,
    );
  }

  return body.data;
}


