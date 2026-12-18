"use client";

import Link from "next/link";
import { formatStroops } from "@/lib/amount";
import { isPastExpiry, linkAvailability, type LinkAvailability, type PaymentLink } from "@/lib/payment-links";
import { RelativeTime } from "@/components/RelativeTime";

const AVAILABILITY: Record<LinkAvailability, { label: string; dot: string; cls: string }> = {
  active: { label: "Active", dot: "●", cls: "text-success" },
  inactive: { label: "Inactive", dot: "○", cls: "text-muted" },
  expired: { label: "Expired", dot: "○", cls: "text-danger" },
  used_up: { label: "Used up", dot: "○", cls: "text-danger" },
};

/** Expiry and usage limits under the status, when the link has any. */
export function LinkLimitsSummary({ link }: { link: PaymentLink }) {
  const parts: React.ReactNode[] = [];
  if (link.expires_at) {
    parts.push(
      <span key="exp">
        {isPastExpiry(link.expires_at) ? "Expired" : "Expires"} <RelativeTime date={link.expires_at} />
      </span>,
    );
  }
  if (link.max_payments != null) {
    parts.push(<span key="uses">{link.payment_count ?? 0} / {link.max_payments} uses</span>);
  }
  if (parts.length === 0) return null;
  return <span className="mt-0.5 flex flex-col text-[11px] text-muted">{parts}</span>;
}

function PaymentLinkRow({
  link,
  walletId,
  onSelect,
  onToggleActive,
}: {
  link: PaymentLink;
  walletId: string;
  onSelect: (link: PaymentLink) => void;
  onToggleActive: (link: PaymentLink) => void;
}) {
  const availability = AVAILABILITY[linkAvailability(link)];
  return (
    <tr
      onClick={() => onSelect(link)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onSelect(link);
        }
      }}
      tabIndex={0}
      className="cursor-pointer transition-colors hover:bg-surface-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-burgundy-bright"
    >
      <td className="py-3 pr-4 text-foreground">{link.name}</td>
      <td className="py-3 pr-4 text-foreground">{link.amount_usdc_stroops !== null ? `$${formatStroops(link.amount_usdc_stroops)}` : "Flexible"}</td>
      <td className="py-3 pr-4">
        <span className={`inline-flex items-center gap-1 text-xs ${availability.cls}`}>{availability.dot} {availability.label}</span>
        <LinkLimitsSummary link={link} />
      </td>
      <td className="py-3 pr-4 font-medium text-foreground">${formatStroops(link.collected_usdc_stroops)}</td>
      <td className="py-3 pr-4 text-muted"><RelativeTime date={link.created_at} /></td>
      <td className="py-3 text-right">
        <Link href={`/dashboard/wallets/${walletId}/payment-links/${encodeURIComponent(link.id)}/edit`} onClick={(e) => e.stopPropagation()} className="mr-3 text-xs text-muted hover:text-foreground">Edit</Link>
        <button type="button" onClick={(e) => { e.stopPropagation(); onToggleActive(link); }} className="text-xs text-muted hover:text-foreground">{link.active ? "Deactivate" : "Activate"}</button>
      </td>
    </tr>
  );
}

export function PaymentLinkList({ links, walletId, onSelect, onToggleActive }: { links: PaymentLink[]; walletId: string; onSelect: (link: PaymentLink) => void; onToggleActive: (link: PaymentLink) => void }) {
  return <tbody className="divide-y divide-divider">{links.map((link) => <PaymentLinkRow key={link.id} link={link} walletId={walletId} onSelect={onSelect} onToggleActive={onToggleActive} />)}</tbody>;
}
