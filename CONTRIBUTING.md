# Contributing

Thanks for your interest in contributing. This document describes the workflow,
conventions, and expectations for changes to this repository.

## Development branch workflow

- All work happens on feature branches created off `dev`.
- `dev` is the integration branch. `main` is reserved for releases.
- Open pull requests against `dev`, not `main`.
- Keep branches short-lived and rebase on `dev` before requesting review.

## Branch naming

Use a short, descriptive prefix followed by a kebab-case summary:

- `feat/<summary>` — new functionality
- `fix/<summary>` — bug fixes
- `chore/<summary>` — tooling, dependencies, housekeeping
- `docs/<summary>` — documentation only
- `refactor/<summary>` — behavior-preserving restructuring

Examples: `feat/retry-backoff`, `fix/null-token-refresh`, `docs/contributing-guide`.

## CI commands

Run these locally before pushing. CI runs the same set:

```sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

- `pnpm install --frozen-lockfile` — install exactly the locked dependency set.
  Do not commit changes to `pnpm-lock.yaml` unless you intentionally changed
  dependencies.
- `pnpm typecheck` — type-check without emitting output.
- `pnpm lint` — run the linter; fix all reported issues.
- `pnpm test` — run the test suite.
- `pnpm build` — verify the project builds.

All five must pass before a pull request is merged.

## Git hooks

`pnpm install` installs [husky](https://typicode.github.io/husky/) hooks that
catch problems before CI does:

- **pre-commit** — runs ESLint (`--max-warnings 0`) on staged JS/TS files only,
  via [lint-staged](https://github.com/lint-staged/lint-staged).
- **pre-push** — runs `pnpm typecheck` across the project.

To skip the hooks, pass `--no-verify` (`git commit --no-verify`,
`git push --no-verify`), or set `HUSKY=0` for a whole shell session
(`HUSKY=0 git push`). CI still runs every check, so skipping a hook only defers
the failure.

## Commit messages and releases

Use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`,
`fix:`, `perf:`, `refactor:`, `docs:`, `test:`, `ci:`, `chore:`, with `!` or a
`BREAKING CHANGE:` footer for breaking changes). Releases depend on them:

1. Work merges into `dev` as usual.
2. When `dev` is merged into `main`, the `Release Please` workflow opens (or
   updates) a release PR against `main`. It bumps the version and adds
   `CHANGELOG.md` entries built from the conventional commits.
3. Merging that release PR tags the release and publishes GitHub release notes.
4. Merge `main` back into `dev` so the version bump and changelog are not lost.

Pull requests are labelled automatically from the paths they change (see
`.github/labeler.yml`). Add any other labels by hand.

## Writing tests

Vitest runs two projects (see `vitest.config.ts`):

- **node** — `src/**/*.test.ts`. The default, for pure logic.
- **dom** — `src/**/*.test.tsx` and hook tests (`src/**/use*.test.ts`), run in
  [happy-dom](https://github.com/capricorn86/happy-dom) with
  [Testing Library](https://testing-library.com/docs/react-testing-library/intro/).

Conventions:

- A plain `.test.ts` that needs browser APIs (`window`, `localStorage`, events)
  opts in with `// @vitest-environment happy-dom` on its first line.
- Never define your own `window` or `localStorage`. Use the real ones, and
  `vi.spyOn(Storage.prototype, "getItem")` (or similar) to simulate failures.
- `src/test/setup.ts` runs after every test: it unmounts rendered components,
  clears `localStorage`/`sessionStorage`, and resets mocks, spies, stubbed
  globals/envs and fake timers. Tests don't need their own teardown for these.
- Render components with `render`/`screen`, drive them with `userEvent`, and
  query by role or label. `@testing-library/jest-dom` matchers
  (`toBeInTheDocument`, `toHaveValue`, …) are available everywhere.
- Mock the network boundary (`vi.mock("@/lib/sdk", …)`), not the code under
  test. For example, the withdraw tests build and sign real transactions.

## Security expectations

These expectations come from `AGENTS.md` and apply to every contribution:

- Never commit secrets, tokens, credentials, or private keys. Use environment
  variables or a secrets manager instead.
- Do not log sensitive values (tokens, passwords, personal data) at any level.
- Validate and sanitize all external input at the boundary.
- Keep dependencies up to date and avoid introducing packages with known
  vulnerabilities.
- Report suspected vulnerabilities privately rather than opening a public issue.

## Comment style

Use one-line comments. Keep them short and explain *why*, not *what*:

```ts
// Retry once because the upstream occasionally returns a transient 503.
```

Avoid multi-line comment blocks and commented-out code. If code is no longer
needed, delete it — version control remembers it.

## Amount precision

Stellar amounts are int64 stroops. The int64 max (9,223,372,036,854,775,807) is
larger than `Number.MAX_SAFE_INTEGER` (2^53 − 1), so amounts **must never travel
through a JS `number`** when they could be that large.

Rules:
- API types use `Stroops` (a branded `string`) from `src/lib/brands.ts`, not `number`.
- Use `formatStroops` and `sumStroops` from `src/lib/amount.ts` for display and arithmetic.
- The same rule applies to memo IDs (uint64) — use the `MemoId` branded type.
- When adding a new API field that is a stroop amount or a memo ID, coordinate with the
  backend to send it as a decimal string and use the branded types on the frontend.

## Pull requests

- Keep changes focused; one logical change per pull request.
- Describe the motivation and the approach in the description.
- Link related issues.
- Ensure the CI commands above pass locally.
- Respond to review feedback promptly.
## Dependencies

CI runs `pnpm audit --prod --audit-level=high` and fails on high or critical
advisories in production dependencies. If it fails, upgrade the affected
package or add a pnpm override. If neither is possible, record a documented
ignore (advisory link plus an expiry date) in `pnpm-workspace.yaml` and remove
it once the fix lands.

## Coverage thresholds

Coverage covers all non-UI `src/lib` modules and `src/proxy.ts` (baseline 50%
for branches, functions, lines and statements). `src/lib/sdk/**` keeps stricter
thresholds (85% branches, 90% functions, lines and statements). CI fails if
either is breached.
