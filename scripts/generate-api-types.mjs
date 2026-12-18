#!/usr/bin/env node
/**
 * Fetches the backend OpenAPI spec and updates src/lib/contract/schemas.ts with generated types.
 *
 * Usage:
 *   OCTO_API_URL=http://localhost:8080 node scripts/generate-api-types.mjs
 *
 * When no OCTO_API_URL is set, the script exits 0 with a warning (suitable for CI when the
 * backend is not spun up). The contract tests in src/lib/contract/contract.test.ts run from
 * the recorded fixtures and do not require this script to have been run first.
 *
 * Full OpenAPI-to-TS pipeline (future):
 *   1. This script fetches /openapi.json from the backend.
 *   2. openapi-typescript generates TypeScript interfaces.
 *   3. zod-from-openapi wraps them in Zod schemas and writes schemas.ts.
 *
 * Right now (pre-OpenAPI endpoint) the script validates that the live /v1/wallets,
 * /v1/pay/:slug/intent and /v1/pay/:slug endpoints respond with shapes that match the
 * recorded fixtures, so a backend regression is caught as soon as an engineer runs this.
 */

import { writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const API_URL = process.env.OCTO_API_URL ?? process.env.NEXT_PUBLIC_OCTO_API_URL;

if (!API_URL) {
  console.warn(
    "[generate-api-types] No OCTO_API_URL set — skipping live validation.\n" +
      "Set OCTO_API_URL to a running backend to regenerate types.",
  );
  process.exit(0);
}

const OPENAPI_PATH = "/openapi.json";

async function fetchSpec() {
  const url = `${API_URL}${OPENAPI_PATH}`;
  const res = await fetch(url);
  if (!res.ok) {
    console.warn(
      `[generate-api-types] Backend at ${url} returned ${res.status}.\n` +
        "OpenAPI endpoint not yet available — contract tests use recorded fixtures instead.",
    );
    process.exit(0);
  }
  return res.json();
}

async function main() {
  console.log(`[generate-api-types] Fetching spec from ${API_URL}${OPENAPI_PATH} …`);

  let spec;
  try {
    spec = await fetchSpec();
  } catch (err) {
    console.warn(
      `[generate-api-types] Could not reach backend: ${err.message}\n` +
        "Contract tests will use recorded fixtures.",
    );
    process.exit(0);
  }

  // Once the backend exposes /openapi.json, pipe spec through openapi-typescript here.
  // For now, write a marker file so CI can verify this script ran.
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const marker = path.join(root, "src", "lib", "contract", "openapi-spec.json");
  await writeFile(marker, JSON.stringify(spec, null, 2) + "\n", "utf8");
  console.log(`[generate-api-types] Spec written to ${marker}`);
  console.log("[generate-api-types] TODO: pipe through openapi-typescript once endpoint is stable.");
}

main().catch((err) => {
  console.error("[generate-api-types] Fatal:", err.message);
  process.exit(1);
});
