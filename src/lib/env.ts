export type StellarNetworkName = "testnet" | "public";

export interface PublicEnvConfig {
  apiUrl: string;
  stellarNetwork: StellarNetworkName;
}

export function parsePublicEnv(
  raw: Record<string, string | undefined> = process.env,
): PublicEnvConfig {
  const apiUrl = (raw.NEXT_PUBLIC_OCTO_API_URL ?? "").trim();
  if (!apiUrl) {
    throw new Error("NEXT_PUBLIC_OCTO_API_URL is required");
  }
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(apiUrl);
  } catch {
    throw new Error(`NEXT_PUBLIC_OCTO_API_URL must be a valid URL: ${apiUrl}`);
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new Error("NEXT_PUBLIC_OCTO_API_URL must use http or https");
  }

  const networkRaw = (raw.NEXT_PUBLIC_STELLAR_NETWORK ?? "testnet").trim().toLowerCase();
  if (networkRaw !== "testnet" && networkRaw !== "public") {
    throw new Error(`Unsupported NEXT_PUBLIC_STELLAR_NETWORK: ${networkRaw}`);
  }

  return {
    apiUrl: apiUrl.replace(/\/+$/, ""),
    stellarNetwork: networkRaw,
  };
}
