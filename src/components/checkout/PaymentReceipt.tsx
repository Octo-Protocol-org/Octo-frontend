"use client";

import { CopyButton } from "@/components/CopyButton";
import { NewTabHint } from "@/components/common/NewTabHint";
import { formatStroops } from "@/lib/amount";
import { explorerTxUrl, network } from "@/lib/network";

// A Stellar transaction hash is 64 hex characters; anything else is an internal reference.
export function isStellarTxHash(value: string | null | undefined): value is string {
  return typeof value === "string" && /^[0-9a-f]{64}$/i.test(value);
}

// Shortens a hash for display while keeping the head and tail recognizable.
export function shortenHash(hash: string) {
  if (hash.length <= 16) return hash;
  return `${hash.slice(0, 8)}…${hash.slice(-8)}`;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mt-1 flex items-center justify-between gap-2 text-sm print:mt-2">
      <span className="shrink-0 text-muted">{label}</span>
      {children}
    </div>
  );
}

/**
 * Checkout receipt (#902). On screen it is a compact card; printed (or saved as PDF from the
 * print dialog) it is a single page with the full reference and no checkout chrome.
 */
export function PaymentReceipt({
  amountStroops,
  merchantName,
  confirmedAt,
  paymentId,
  txRef,
}: {
  amountStroops: number | null;
  merchantName: string | null;
  confirmedAt: Date | null;
  paymentId: string | null;
  txRef: string | null;
}) {
  const explorerUrl = isStellarTxHash(txRef) ? explorerTxUrl(txRef) : null;

  return (
    <div className="mt-5 w-full rounded-lg border border-border p-4 text-left break-inside-avoid print:mt-0 print:border-0 print:p-0">
      {/* Print-only heading; the on-screen page already says what this is. */}
      <div className="hidden print:block print:mb-6">
        <p className="text-2xl font-semibold text-foreground">Payment receipt</p>
        <p className="mt-1 text-sm text-muted">Processed by Octo</p>
      </div>
      <p className="text-xs text-muted print:hidden">Receipt</p>
      {amountStroops !== null && (
        <Row label="Amount">
          <span className="font-medium text-foreground">${formatStroops(amountStroops, 2)} (USDC)</span>
        </Row>
      )}
      {merchantName && (
        <Row label="Paid to">
          <span className="font-medium text-foreground">{merchantName}</span>
        </Row>
      )}
      {confirmedAt && (
        <Row label="Date">
          <time dateTime={confirmedAt.toISOString()} className="text-foreground">
            {confirmedAt.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
          </time>
        </Row>
      )}
      {paymentId && (
        <Row label="Payment ID">
          <span className="truncate font-mono text-xs text-foreground print:whitespace-normal print:break-all">
            {paymentId}
          </span>
        </Row>
      )}
      {txRef && (
        <Row label="Transaction">
          <span className="flex min-w-0 items-center gap-1">
            {/* Short on screen, full on paper so the reference can be looked up later. */}
            <span className="truncate font-mono text-xs text-foreground print:hidden" title={txRef}>
              {shortenHash(txRef)}
            </span>
            <span className="hidden font-mono text-xs text-foreground print:inline print:break-all">{txRef}</span>
            <CopyButton value={txRef} className="shrink-0 text-xs text-muted hover:text-foreground print:hidden" />
          </span>
        </Row>
      )}
      {/* A testnet receipt must say so, so it can't pass for a real payment. */}
      {network.isTestnet && (
        <Row label="Network">
          <span className="text-foreground">Stellar {network.displayName} (test funds)</span>
        </Row>
      )}
      {explorerUrl && (
        <a
          href={explorerUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block text-xs font-medium text-foreground underline hover:no-underline print:hidden"
        >
          View on Stellar Expert ↗
          <NewTabHint />
        </a>
      )}
    </div>
  );
}
