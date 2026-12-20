export const metadata = { title: "Changelog — Octo" };

import { Prose, Callout } from "@/components/docs/DocsUI";

export default function Changelog() {
  return (
    <Prose>
      <p className="text-xs font-semibold uppercase tracking-wide text-burgundy-bright">
        Reference
      </p>
      <h1 className="mt-2 text-4xl font-semibold text-foreground">
        Changelog &amp; versioning
      </h1>
      <p>
        This page lists notable changes to the Octo API and documents how we
        deprecate endpoints. Entries are dated, newest first.
      </p>

      <Callout type="note">
        Maintainers: this page is seeded without release history because the
        repository has no tagged releases or API changelog to copy from. Add a
        dated entry here whenever an API-visible change ships.
      </Callout>

      <h2>Versioning</h2>
      <p>
        The API is versioned in the path (<code>/v1/...</code>). Additive
        changes such as new endpoints, new optional request fields and new
        response fields ship within the current version, so clients should
        ignore response fields they do not recognise. Breaking changes require
        a new path version.
      </p>

      <h2>Deprecation policy</h2>
      <ul>
        <li>
          Deprecated endpoints are announced in this changelog with the date of
          deprecation and the replacement to use.
        </li>
        <li>
          A deprecated endpoint keeps working until the removal date listed in
          its entry. The exact notice period is set by the backend team and
          will be stated here once confirmed.
        </li>
        <li>
          Removals are listed as their own entry on the removal date.
        </li>
      </ul>

      <h2>Entries</h2>
      <h3>Unreleased</h3>
      <ul>
        <li>No API-visible changes recorded yet.</li>
      </ul>
    </Prose>
  );
}
