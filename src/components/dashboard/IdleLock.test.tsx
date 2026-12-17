import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { IdleTimerResult } from "@/lib/useIdleTimer";

const mockUseIdleTimer = vi.fn<(opts: {
  timeoutMs: number;
  warnBeforeMs: number;
  onWarn?: () => void;
  onIdle: () => void;
}) => IdleTimerResult>();

vi.mock("@/lib/useIdleTimer", () => ({
  useIdleTimer: (opts: {
    timeoutMs: number;
    warnBeforeMs: number;
    onWarn?: () => void;
    onIdle: () => void;
  }) => mockUseIdleTimer(opts),
}));

import { IdleLock } from "./IdleLock";

describe("IdleLock", () => {
  beforeEach(() => {
    mockUseIdleTimer.mockReset();
  });

  it("renders nothing while active and wires onLogout to useIdleTimer onIdle", () => {
    const onLogout = vi.fn();
    mockUseIdleTimer.mockReturnValue({
      state: "active",
      remainingMs: 15 * 60 * 1000,
      reset: vi.fn(),
    });

    const html = renderToStaticMarkup(<IdleLock onLogout={onLogout} />);
    expect(html).toBe("");
    expect(mockUseIdleTimer).toHaveBeenCalledOnce();

    const opts = mockUseIdleTimer.mock.calls[0]?.[0];
    expect(opts?.timeoutMs).toBe(15 * 60 * 1000);
    expect(opts?.warnBeforeMs).toBe(60 * 1000);
    opts?.onIdle();
    expect(onLogout).toHaveBeenCalledOnce();
  });

  it("renders inactivity warning banner with countdown and threshold announcement", () => {
    const onLogout = vi.fn();
    mockUseIdleTimer.mockReturnValue({
      state: "warning",
      remainingMs: 60 * 1000,
      reset: vi.fn(),
    });

    const html = renderToStaticMarkup(<IdleLock onLogout={onLogout} />);
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('aria-label="Inactivity warning"');
    expect(html).toContain("Stay signed in");
    expect(html).toContain("due to inactivity.");
  });
});
