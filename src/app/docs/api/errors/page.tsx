export const metadata = { title: "Error codes — Octo" };

import Link from "next/link";
import { Prose, Code, Callout } from "@/components/docs/DocsUI";

const STATUSES: [string, string, string][] = [
  ["400", "Invalid request (bad input).", "Fix the request body or parameters; do not retry unchanged."],
  ["401", "Missing or invalid credentials.", "Send a valid token or API key. Withdrawals reject API keys with 401."],
  ["404", "Not found, or not authorized for this resource.", "Check the id and that the credential owns the resource."],
  ["409", "Conflict, e.g. a reused idempotency key.", "Use a fresh key for a new operation, or treat it as already done."],
  ["429", "Too many requests.", "Wait for Retry-After (if sent), then retry with backoff."],
  ["5xx", "Server error. The client shows a generic message.", "Retry reads with backoff; see rate limits & retries."],
];

export default function ApiErrors() {
  return (
    <Prose>
      <p className="text-xs font-semibold uppercase tracking-wide text-burgundy-bright">
        API Reference
      </p>
      <h1 className="mt-2 text-4xl font-semibold text-foreground">
        Error codes
      </h1>

      <h2>Envelope</h2>
      <p>Errors use the standard response envelope with a null payload:</p>
      <Code>{`{
  "statusCode": 400,
  "message": "human-readable reason",
  "data": null
}`}</Code>
      <p>
        The envelope can also report an error <code>statusCode</code> inside an
        HTTP 2xx response, so check <code>statusCode</code> as well as the HTTP
        status.
      </p>

      <h2>Status codes</h2>
      <table>
        <thead>
          <tr>
            <th>Status</th>
            <th>Meaning</th>
            <th>What to do</th>
          </tr>
        </thead>
        <tbody>
          {STATUSES.map(([s, m, f]) => (
            <tr key={s}>
              <td>
                <code>{s}</code>
              </td>
              <td>{m}</td>
              <td>{f}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <Callout type="note">
        There is no machine-readable error-code field in the envelope today,
        and the repository does not list the exact <code>message</code> strings
        returned by each endpoint. Maintainers: add a per-endpoint table of
        messages once the backend list is confirmed.
      </Callout>

      <p>
        See also <Link href="/docs/api/rate-limits">Rate limits &amp; retries</Link>{" "}
        and the <Link href="/docs/api">API overview</Link>.
      </p>
    </Prose>
  );
}
