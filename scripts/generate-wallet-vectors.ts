/**
 * Regenerates the cross-implementation wallet vectors consumed by src/lib/sdk/sdk.test.ts.
 *
 * Run: pnpm tsx scripts/generate-wallet-vectors.ts
 *
 * The fixture pins mnemonic → derivation path → signing seed → Stellar public key plus a
 * deterministic password-encrypted backup blob. Salt and nonce come from a seeded PRNG so the
 * committed ciphertext is byte-for-byte reproducible; only the derivation inputs are secrets
 * and they are public test vectors, never real wallet material.
 *
 * After regenerating, cross-check every vector against the Rust `octo-wallet-core` provision
 * tests (mnemonic → public key, and the backup blob's KDF parameters) before committing: a
 * divergence between the two implementations makes wallets unrecoverable across them.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { fromMnemonic, keypairFromRawSeed } from "../src/lib/sdk/keys";
import { encryptSeed } from "../src/lib/sdk/crypto";

const OUT = join(process.cwd(), "src/lib/sdk/vectors/wallet-core.fixture.json");
const DERIVATION_PATH = "m/44'/148'/0'";

// Public BIP-39/SEP-0005 test vectors only; the first is the canonical vector asserted by the
// Rust octo-wallet-core provision tests.
const VECTORS = [
  {
    name: "sep-0005 canonical (asserted by octo-wallet-core)",
    mnemonic: "illness spike retreat truth genius clock brain pass fit cave bargain toe",
    password: "octo-vector-password-1",
    seed: 1,
  },
  {
    name: "all-zebras BIP-39 vector",
    mnemonic: "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about",
    password: "octo-vector-password-2",
    seed: 2,
  },
];

// Deterministic byte stream: xorshift32 seeded per vector, so salt/nonce/ciphertext are stable.
function seededRandom(seed: number) {
  let state = seed >>> 0 || 1;
  return {
    fill(target: Uint8Array) {
      for (let i = 0; i < target.length; i++) {
        state ^= state << 13;
        state ^= state >>> 17;
        state ^= state << 5;
        state >>>= 0;
        target[i] = state & 0xff;
      }
      return target;
    },
  };
}

function toHex(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString("hex");
}

// Pin crypto.getRandomValues so encryptSeed produces the same blob on every run.
async function withSeededRandom<T>(seed: number, run: () => Promise<T>): Promise<T> {
  const random = seededRandom(seed);
  const target = crypto as unknown as { getRandomValues: (view: ArrayBufferView) => ArrayBufferView };
  const real = target.getRandomValues;
  target.getRandomValues = (view: ArrayBufferView) =>
    random.fill(view as unknown as Uint8Array) as ArrayBufferView;
  try {
    return await run();
  } finally {
    target.getRandomValues = real;
  }
}

async function main(): Promise<void> {
  const vectors = [];
  for (const spec of VECTORS) {
    const wallet = fromMnemonic(spec.mnemonic);
    const signingSeed = wallet.keypair.rawSecretKey();
    const backup = await withSeededRandom(spec.seed, () => encryptSeed(spec.mnemonic, spec.password));

    // Fail the generation early if seed recovery does not reproduce the same account.
    if (keypairFromRawSeed(signingSeed).publicKey() !== wallet.publicKey) {
      throw new Error(`Vector ${spec.name}: raw seed does not reproduce the public key.`);
    }

    vectors.push({
      name: spec.name,
      mnemonic: spec.mnemonic,
      derivation_path: DERIVATION_PATH,
      public_key: wallet.publicKey,
      signing_seed_hex: toHex(signingSeed),
      password: spec.password,
      backup,
    });
  }

  const fixture = {
    generated_by: "scripts/generate-wallet-vectors.ts",
    regenerate: "pnpm tsx scripts/generate-wallet-vectors.ts",
    cross_check: "Every vector must also hold in the Rust octo-wallet-core provision tests before merging a regeneration.",
    derivation_path_constant: DERIVATION_PATH,
    vectors,
  };

  await mkdir(dirname(OUT), { recursive: true });
  const previous = await readFile(OUT, "utf8").catch(() => null);
  await writeFile(OUT, `${JSON.stringify(fixture, null, 2)}\n`);
  console.log(
    previous === JSON.stringify(fixture, null, 2) + "\n"
      ? `Wrote ${OUT} (unchanged)`
      : `Wrote ${OUT} (${vectors.length} vectors)`,
  );
  for (const v of vectors) console.log(`  ${v.name}: ${v.public_key}`);
}

void main();
