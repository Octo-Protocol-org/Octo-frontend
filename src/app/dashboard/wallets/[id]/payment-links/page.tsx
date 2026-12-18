"use client";

import { errorMessage } from "@/lib/api";
import { paymentLinkUrl } from "@/lib/format";
import { use, useCallback, useState } from "react";
import { useCursorPagination } from "@/lib/useCursorPagination";
import { useAuth } from "@/lib/useAuth";
import { useWallet } from "@/lib/useWallet";
import { PaymentLinkList } from "@/components/payment-links/PaymentLinkList";
import { PaymentLinkDetail } from "@/components/payment-links/PaymentLinkDetail";
import { CreatePaymentLinkForm } from "@/components/payment-links/CreatePaymentLinkForm";
import {
  listPaymentLinksPage,
  setPaymentLinkActive,
  type PaymentLink,
} from "@/lib/payment-links";
import { asAuthToken, asWalletId } from "@/lib/brands";
import { formatStroops, sumStroops } from "@/lib/amount";
import { Modal, CopyField, ConfirmModal } from "@/components/dashboard/Modal";
import { Stat, ActionButton, Panel, Empty } from "@/components/dashboard/WalletUI";
import { Pagination } from "@/components/dashboard/Pagination";
import { PageSpinner } from "@/components/OctoSpinner";
import { usePolling } from "@/lib/usePolling";
import { useLeaveGuard } from "@/lib/useLeaveGuard";

// Dynamic render so the strict nonce CSP (src/proxy.ts) applies — matches the other
// /dashboard/wallets/:id/* pages, which all read wallet-scoped data.
import { WalletPageShell } from "@/components/dashboard/WalletPageShell";
export const dynamic = "force-dynamic";

export default function PaymentLinksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user, token, loading } = useAuth();

  const { wallet } = useWallet(id);
  const [creating, setCreating] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  // A half-filled create form prompts before it is closed or the page is left (#900).
  const [createDirty, setCreateDirty] = useState(false);
  const leave = useLeaveGuard(showCreate && createDirty);
  const closeCreate = useCallback(() => {
    setShowCreate(false);
    setCreateDirty(false);
  }, []);
  const [created, setCreated] = useState<PaymentLink | null>(null);
  const [selected, setSelected] = useState<PaymentLink | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deactivating, setDeactivating] = useState<PaymentLink | null>(null);

  const {
    rows: links,
    setRows: setLinks,
    page,
    hasPrev,
    hasNext,
    loading: refreshing,
    error: listError,
    refresh,
    refreshSilently,
    next,
    prev,
  } = useCursorPagination(
    (before) => listPaymentLinksPage(asAuthToken(token ?? ""), asWalletId(id), { before }),
    [id, token],
    "Could not load payment links.",
    Boolean(token),
  );
  const error = actionError ?? listError;

  // Silently re-fetch so a just-received payment (collected total) shows up without a manual
  // refresh. Page 1 only — refreshing a deeper page would shift rows under the user.
  const pollFn = useCallback(async () => {
    if (!token || hasPrev) return;
    await refreshSilently();
  }, [token, hasPrev, refreshSilently]);
  usePolling(pollFn, 5000);

  // Deactivating cuts off anyone on the checkout, so it asks first. Reactivating does not.
  function requestToggle(link: PaymentLink) {
    if (link.active) setDeactivating(link);
    else handleToggleActive(link);
  }

  async function handleToggleActive(link: PaymentLink) {
    if (!token) return;
    try {
      const updated = await setPaymentLinkActive(asAuthToken(token), asWalletId(id), link.id, !link.active);
      setLinks((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
    } catch (e) {
      setActionError(errorMessage(e, "Could not update the link."));
    }
  }

  const totalCollected = sumStroops(links.map((l) => l.collected_usdc_stroops));
  const activeCount = links.filter((l) => l.active).length;
  const paidLinks = links.filter((l) => sumStroops([l.collected_usdc_stroops]) > BigInt(0));
  const avgPayment = paidLinks.length > 0 ? totalCollected / BigInt(paidLinks.length) : BigInt(0);

  if (loading || !user) {
    return (
      <PageSpinner />
    );
  }

  return (
    <>
    <WalletPageShell
      walletId={id}
      walletName={wallet?.label ?? "Master wallet"}
      section="Payment Links"
      blockNavigation={leave.blockNavigation}
      guardLeave={leave.guard}
    >

            <div className="mx-auto w-full max-w-6xl space-y-6">
              <div>
                <h1 className="text-2xl font-semibold text-foreground">Payment Links</h1>
                <p className="mt-1 text-sm text-muted">
                  Shareable public URLs to accept USDC payments. Share via email, social
                  media, or embed on your website.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <Stat label="Links on this page" value={String(links.length)} />
                <Stat label="Active on this page" value={String(activeCount)} />
                <Stat
                  label="Total collected (this page)"
                  value={`$${formatStroops(totalCollected)}`}
                />
                <Stat
                  label="Avg. collected per paid link (this page)"
                  value={`$${formatStroops(avgPayment)}`}
                />
              </div>

              <div className="flex flex-wrap gap-3">
                <ActionButton label="+ Create link" onClick={() => setShowCreate(true)} />
                <ActionButton
                  label={refreshing ? "Refreshing…" : "Refresh"}
                  onClick={refresh}
                  loading={refreshing}
                />
              </div>

              {error && (
                <p className="rounded-lg border border-danger-border bg-danger-bg px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              )}

              <Panel title={`${links.length} payment link${links.length === 1 ? "" : "s"}`}>
                {links.length === 0 ? (
                  <Empty>No payment links yet. Create one to start accepting USDC.</Empty>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <caption className="sr-only">
                        {links.length} payment link{links.length === 1 ? "" : "s"} for this wallet
                      </caption>
                      <thead>
                        <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted">
                          <th scope="col" className="pb-3 pr-4 font-medium">Name</th>
                          <th scope="col" className="pb-3 pr-4 font-medium">Amount</th>
                          <th scope="col" className="pb-3 pr-4 font-medium">Status</th>
                          <th scope="col" className="pb-3 pr-4 font-medium">Collected</th>
                          <th scope="col" className="pb-3 pr-4 font-medium">Created</th>
                          <th scope="col" className="pb-3 font-medium"><span className="sr-only">Actions</span></th>
                        </tr>
                      </thead>
                      <PaymentLinkList
                        links={links}
                        onSelect={setSelected}
                        onToggleActive={requestToggle}
                        walletId={id}
                      />
                    </table>
                  </div>
                )}
                <Pagination
                  page={page}
                  hasPrev={hasPrev}
                  hasNext={hasNext}
                  loading={refreshing}
                  onPrev={prev}
                  onNext={next}
                />
              </Panel>
            </div>

    </WalletPageShell>

      {deactivating && (
        <ConfirmModal
          title="Deactivate payment link?"
          message="Anyone currently on the checkout will see “Link not found” straight away."
          confirmLabel="Deactivate"
          destructive
          onConfirm={() => {
            const link = deactivating;
            setDeactivating(null);
            handleToggleActive(link);
          }}
          onClose={() => setDeactivating(null)}
        />
      )}

      {showCreate && (
        <CreatePaymentLinkForm
          walletId={id}
          token={token}
          creating={creating}
          setCreating={setCreating}
          onClose={() => leave.guard(closeCreate)}
          onDirtyChange={setCreateDirty}
          onCreated={(link) => {
            setLinks((prev) => [link, ...prev]);
            closeCreate();
            setCreated(link);
          }}
        />
      )}

      {leave.pending && (
        <ConfirmModal
          title="Discard this payment link?"
          message="The details you entered haven't been saved."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          destructive
          onConfirm={leave.confirmLeave}
          onClose={leave.cancelLeave}
        />
      )}

      {created && (
        <Modal title="Payment link created" onClose={() => setCreated(null)}>
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Share this link with your customers — anyone with it can pay, no Octo
              account required.
            </p>
            <CopyField
              label="Payment link"
              value={paymentLinkUrl(created)}
              qr
            />
          </div>
        </Modal>
      )}

      {selected && (
        <PaymentLinkDetail
          link={selected}
          walletId={id}
          token={token}
          onClose={() => setSelected(null)}
        />
      )}
  </>
  );
}
