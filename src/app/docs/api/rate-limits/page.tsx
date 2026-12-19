export const metadata = { title: "Rate limits & retries — Octo" };

import { Prose, Code, Callout } from "@/components/docs/DocsUI";

export default function ApiRateLimits() {
  return (
    <Prose>
      <p className="text-xs font-semibold uppercase tracking-wide text-burgundy-bright">
        API Reference
      </p>
      <h1 className="mt-2 text-4xl font-semibold text-foreground">
        Rate limits &amp; retries
      </h1>

      <Callout type="warning">
        The numeric rate limits (requests per window, per key or per IP) are
        not defined anywhere in this repository, so none are published here.
        Maintainers: confirm the values with the backend team and add them to
        this page.
      </Callout>

      <h2>What the client does today</h2>
      <p>
        When the API answers <code>429 Too Many Requests</code>, the Octo web
        client reads the <code>Retry-After</code> header and exposes it as a
        number of seconds (rounded up, minimum 1). Both forms are accepted:
        delta-seconds (<code>120</code>) and an HTTP date. If the header is
        missing or unparseable, no delay is reported and you should fall back
        to your own backoff.
      </p>
      <p>
        <code>5xx</code> responses are surfaced as a generic &ldquo;try again in
        a moment&rdquo; error and are safe to retry for reads.
      </p>

      <h2>Idempotency</h2>
      <p>
        Wallet creation (<code>POST /v1/wallets</code>) accepts an optional{" "}
        <code>Idempotency-Key</code> header. Reusing a key can return{" "}
        <code>409</code>. Generate one key per logical operation and reuse it
        on every retry of that operation. Idempotency expectations for
        withdrawals are not documented in the repository and need backend
        confirmation; until then, do not blindly retry a withdrawal confirm
        that may have reached the network, and check wallet transactions first.
      </p>

      <h2>Backoff example</h2>
      <p>
        Honour <code>Retry-After</code> when present; otherwise use exponential
        backoff with full jitter.
      </p>
      <Code>{`async function withRetry(fn, { retries = 5, baseMs = 500, capMs = 30000 } = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const retryable = err.status === 429 || err.status >= 500;
      if (!retryable || attempt >= retries) throw err;
      const exp = Math.min(capMs, baseMs * 2 ** attempt);
      const delay = err.retryAfterSeconds
        ? err.retryAfterSeconds * 1000
        : Math.random() * exp; // full jitter
      await new Promise((r) => setTimeout(r, delay));
    }
  }
}`}</Code>
    </Prose>
  );
}
