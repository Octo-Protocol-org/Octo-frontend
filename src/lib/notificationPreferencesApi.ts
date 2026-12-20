/** Transactional email preferences. Endpoint is assumed; see the PR description. */

import { apiFetch } from "./api";

/** One flag per optional email. Security emails (sign-in codes, password reset) are never optional. */
export type NotificationPreferences = {
  deposit_email: boolean;
  withdrawal_success_email: boolean;
  withdrawal_failed_email: boolean;
};

export type NotificationPreferenceKey = keyof NotificationPreferences;

const PATH = "/v1/auth/me/notification-preferences";

export function getNotificationPreferences(token: string) {
  return apiFetch<NotificationPreferences>(PATH, { token });
}

/** Sends only the changed flag; the server applies it to emails sent from then on. */
export function updateNotificationPreference(token: string, key: NotificationPreferenceKey, enabled: boolean) {
  return apiFetch<NotificationPreferences>(PATH, {
    method: "PUT",
    token,
    body: JSON.stringify({ [key]: enabled }),
  });
}
