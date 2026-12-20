"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import {
  getNotificationPreferences,
  updateNotificationPreference,
  type NotificationPreferenceKey,
  type NotificationPreferences,
} from "@/lib/notificationPreferencesApi";

const OPTIONS: { key: NotificationPreferenceKey; label: string; hint: string }[] = [
  { key: "deposit_email", label: "Deposits", hint: "When a deposit lands in one of your wallets." },
  {
    key: "withdrawal_success_email",
    label: "Successful withdrawals",
    hint: "Keep this on: it is how you would spot a withdrawal you didn't make.",
  },
  { key: "withdrawal_failed_email", label: "Failed withdrawals", hint: "When a withdrawal could not be completed." },
];

/** Toggles for optional transactional emails; each change saves immediately and rolls back on failure. */
export function NotificationPreferencesForm({ token }: { token: string }) {
  const [prefs, setPrefs] = useState<NotificationPreferences | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState<NotificationPreferenceKey | null>(null);

  useEffect(() => {
    let cancelled = false;
    getNotificationPreferences(token)
      .then((p) => {
        if (!cancelled) setPrefs(p);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(errorMessage(err, "Failed to load email preferences."));
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function toggle(key: NotificationPreferenceKey, enabled: boolean) {
    if (!prefs) return;
    const previous = prefs;
    setPrefs({ ...prefs, [key]: enabled });
    setSaving(key);
    try {
      setPrefs(await updateNotificationPreference(token, key, enabled));
      toast.success("Email preferences saved.");
    } catch (err) {
      setPrefs(previous);
      toast.error(errorMessage(err, "Failed to save email preferences."));
    } finally {
      setSaving(null);
    }
  }

  return (
    <div className="mx-auto mt-10 max-w-2xl">
      <h2 className="text-2xl font-semibold text-foreground">Email notifications</h2>
      <p className="mt-1 text-sm text-muted">
        Choose which account emails you receive. Sign-in codes and password resets are always sent.
      </p>
      <div className="mt-6 space-y-3 rounded-2xl border border-border bg-burgundy-soft/30 p-6">
        {loadError && (
          <p className="rounded-lg border border-burgundy/40 bg-burgundy/10 px-3 py-2 text-sm text-burgundy-bright">
            {loadError}
          </p>
        )}
        {!prefs && !loadError && <p className="text-sm text-muted">Loading preferences…</p>}
        {prefs &&
          OPTIONS.map(({ key, label, hint }) => (
            <label
              key={key}
              htmlFor={`notify-${key}`}
              className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-border bg-surface-raised px-4 py-3"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-foreground">{label}</span>
                <span className="mt-0.5 block text-xs text-muted">{hint}</span>
              </span>
              <input
                id={`notify-${key}`}
                type="checkbox"
                role="switch"
                checked={prefs[key]}
                disabled={saving !== null}
                onChange={(e) => toggle(key, e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-burgundy-bright disabled:opacity-60"
              />
            </label>
          ))}
      </div>
    </div>
  );
}
