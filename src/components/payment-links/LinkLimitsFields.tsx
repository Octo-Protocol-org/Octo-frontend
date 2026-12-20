"use client";

const inputCls =
  "mt-1 w-full rounded-lg border border-border bg-surface-sunken px-3 py-2 text-sm text-foreground outline-none focus:border-burgundy/50";

/** Optional expiry and maximum-uses inputs shared by the create and edit forms. */
export function LinkLimitsFields({
  idPrefix,
  expiresAt,
  onExpiresAtChange,
  maxPayments,
  onMaxPaymentsChange,
}: {
  idPrefix: string;
  /** A `datetime-local` value in the viewer's time zone. */
  expiresAt: string;
  onExpiresAtChange: (value: string) => void;
  maxPayments: string;
  onMaxPaymentsChange: (value: string) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor={`${idPrefix}-expires`} className="text-sm font-medium text-foreground">
          Expires (optional)
        </label>
        <input
          id={`${idPrefix}-expires`}
          type="datetime-local"
          value={expiresAt}
          onChange={(e) => onExpiresAtChange(e.target.value)}
          className={inputCls}
        />
        <p className="mt-1 text-[11px] text-muted">Your local time. Leave empty to never expire.</p>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-max-payments`} className="text-sm font-medium text-foreground">
          Maximum uses (optional)
        </label>
        <input
          id={`${idPrefix}-max-payments`}
          inputMode="numeric"
          value={maxPayments}
          onChange={(e) => onMaxPaymentsChange(e.target.value)}
          placeholder="Unlimited"
          className={inputCls}
        />
        <p className="mt-1 text-[11px] text-muted">Closes after this many confirmed payments.</p>
      </div>
    </div>
  );
}
