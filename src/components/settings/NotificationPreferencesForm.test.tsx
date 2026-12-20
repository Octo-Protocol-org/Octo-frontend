import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NotificationPreferencesForm } from "./NotificationPreferencesForm";
import * as api from "@/lib/notificationPreferencesApi";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const PREFS = { deposit_email: true, withdrawal_success_email: true, withdrawal_failed_email: false };

describe("NotificationPreferencesForm", () => {
  it("loads preferences and saves a toggle", async () => {
    vi.spyOn(api, "getNotificationPreferences").mockResolvedValue(PREFS);
    const update = vi
      .spyOn(api, "updateNotificationPreference")
      .mockResolvedValue({ ...PREFS, deposit_email: false });

    render(<NotificationPreferencesForm token="tok" />);
    const deposits = await screen.findByRole("switch", { name: /Deposits/ });
    expect(deposits).toBeChecked();

    fireEvent.click(deposits);
    expect(update).toHaveBeenCalledWith("tok", "deposit_email", false);
    await waitFor(() => expect(deposits).not.toBeChecked());
  });

  it("rolls back when saving fails", async () => {
    vi.spyOn(api, "getNotificationPreferences").mockResolvedValue(PREFS);
    vi.spyOn(api, "updateNotificationPreference").mockRejectedValue(new Error("nope"));

    render(<NotificationPreferencesForm token="tok" />);
    const failed = await screen.findByRole("switch", { name: /Failed withdrawals/ });
    fireEvent.click(failed);
    await waitFor(() => expect(failed).not.toBeChecked());
    expect(failed).not.toBeDisabled();
  });
});
