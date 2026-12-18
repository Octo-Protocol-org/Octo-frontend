# Nonce-based `style-src` trial (Report-Only)

Tracking issue: #903. Status: **trial — not enforced.**

## Why

Strict routes (`/login`, `/signup`, `/forgot-password`, `/dashboard`, `/pay`) enforce
`style-src 'self' 'unsafe-inline'`. Inline styles cannot run code, but injected CSS can still leak
attribute values (e.g. `input[value^="a"] { background: url(...) }`). `img-src`/`font-src` narrow
where such a request can go, but don't remove the primitive. A nonce-based `style-src` would.

## How the trial works

Set `CSP_STYLE_NONCE_REPORT_ONLY=1` (or `true`). On strict routes only, `src/proxy.ts` then sends,
alongside the unchanged enforced policy:

```
Content-Security-Policy-Report-Only: style-src 'self' 'nonce-<per-request>'; report-uri …; report-to csp-endpoint
```

- Nothing is blocked; browsers only report.
- It reuses the request's script nonce, which Next.js already stamps onto the inline `<style>` tags it
  generates, so Next's own styles should not report.
- The policy holds only `style-src`, so every report from this header is a style finding.
- Reports go to `CSP_REPORT_ENDPOINT`. Without it, violations only appear in the browser console.
- Static routes are untouched.

## Known sources of inline styles (expected reports)

Reports show `effective-directive` as `style-src-elem` (a `<style>` element) or `style-src-attr`
(a `style="…"` attribute).

| Source | Directive | Notes / path to enforcement |
| --- | --- | --- |
| `sonner` toaster (`ThemedToaster`, root layout) | `style-src-elem` | Injects its stylesheet with `document.createElement('style')` and no nonce. Fix: import `sonner/dist/styles.css` and stop the runtime injection, or pass a nonce if the library adds support. |
| React `style={…}` props rendered on the server | `style-src-attr` | `style` attributes in the SSR HTML. Found in `AuthShell`, `DashboardBackground`, `Parallax`, `Skeleton`, `BudgetMeter`, `PayWithOctoSnippet`, `global-error`. Fix: move to classes / CSS variables set from a stylesheet, or allow attributes only via `style-src-attr 'unsafe-inline'` (weaker but scoped). |
| Canvas scenes and `Parallax` (`canvas.style.width`, `inner.style.transform`) | — | Set via the CSSOM after load; CSP does not govern CSSOM writes, so these should **not** report. Confirm in the trial. |
| `canvas-confetti` (checkout success) | — | Sizes its canvas via the CSSOM; should not report. Confirm in the trial. |
| Browser extensions, autofill, translators | either | Noise; see [csp-reporting.md](csp-reporting.md#3-expected-noise-vs-incident-signals). |

## Before enforcing

1. Run the trial for at least 72 hours on preview/staging and production with reporting on.
2. Record every non-noise finding in the table above with its fix.
3. Fix `sonner` and the SSR `style` attributes (or decide on a scoped `style-src-attr`).
4. Only then move the policy into the enforced header, following
   [the staged rollout](csp-reporting.md#5-staged-rollout-for-csp-changes).

## Findings log

| Date | Route | Directive | Source | Decision |
| --- | --- | --- | --- | --- |
| _pending trial_ | | | | |
