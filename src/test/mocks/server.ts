// Node-side MSW server for Vitest; opt in per test file with `useMswServer()`.
import { afterAll, afterEach, beforeAll } from "vitest";
import { setupServer } from "msw/node";
import { handlers } from "./handlers";

export const server = setupServer(...handlers);

/** Start the server for this file; unhandled requests fail the test so no call escapes to the network. */
export function useMswServer(): void {
  beforeAll(() => server.listen({ onUnhandledFrame: "error" }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());
}
