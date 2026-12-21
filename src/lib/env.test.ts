import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "./env";

describe("parsePublicEnv", () => {
  it("parses valid public env configuration and strips trailing slash", () => {
    expect(
      parsePublicEnv({
        NEXT_PUBLIC_OCTO_API_URL: "https://api.octo.example/",
        NEXT_PUBLIC_STELLAR_NETWORK: "public",
      }),
    ).toEqual({
      apiUrl: "https://api.octo.example",
      stellarNetwork: "public",
    });
  });

  it("throws on missing or invalid API URL or unsupported network", () => {
    expect(() => parsePublicEnv({})).toThrow("NEXT_PUBLIC_OCTO_API_URL is required");
    expect(() =>
      parsePublicEnv({ NEXT_PUBLIC_OCTO_API_URL: "not-a-url" }),
    ).toThrow("must be a valid URL");
    expect(() =>
      parsePublicEnv({
        NEXT_PUBLIC_OCTO_API_URL: "https://api.octo.example",
        NEXT_PUBLIC_STELLAR_NETWORK: "devnet",
      }),
    ).toThrow("Unsupported NEXT_PUBLIC_STELLAR_NETWORK");
  });
});
