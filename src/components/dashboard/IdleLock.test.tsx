import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { IdleLock } from "./IdleLock";

// Mirrors IdleLock's constants: 15 min timeout, warning shown for the final minute.
const TIMEOUT_MS = 15 * 60 * 1000;
const WARN_AT_MS = TIMEOUT_MS - 60 * 1000;

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

const banner = () => screen.queryByRole("alertdialog", { name: "Inactivity warning" });

/** The screen-reader-only live text, separate from the aria-hidden per-second counter. */
function announcement(): string {
  return banner()?.querySelector(".sr-only")?.textContent ?? "";
}

describe("IdleLock", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it("stays hidden until the warning threshold", () => {
    render(<IdleLock onLogout={vi.fn()} />);
    expect(banner()).not.toBeInTheDocument();
    advance(WARN_AT_MS - 1);
    expect(banner()).not.toBeInTheDocument();
  });

  it("shows the warning and focuses 'Stay signed in' one minute before expiry", () => {
    render(<IdleLock onLogout={vi.fn()} />);
    advance(WARN_AT_MS);
    expect(banner()).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Stay signed in" })).toHaveFocus();
  });

  it("announces only at the 60s and 10s thresholds", () => {
    render(<IdleLock onLogout={vi.fn()} />);
    advance(WARN_AT_MS);
    expect(announcement()).toBe("You'll be signed out in 1:00 due to inactivity.");

    advance(1_000);
    expect(announcement()).toBe("");

    advance(29_000);
    expect(announcement()).toBe("");

    advance(20_000);
    expect(announcement()).toBe("You'll be signed out in 0:10 due to inactivity.");

    advance(1_000);
    expect(announcement()).toBe("");
  });

  it("calls onLogout exactly once at expiry", () => {
    const onLogout = vi.fn();
    render(<IdleLock onLogout={onLogout} />);
    advance(TIMEOUT_MS - 1);
    expect(onLogout).not.toHaveBeenCalled();
    advance(1);
    expect(onLogout).toHaveBeenCalledTimes(1);
    expect(banner()).not.toBeInTheDocument();
    advance(TIMEOUT_MS);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it("'Stay signed in' dismisses the warning and restarts the full timeout", () => {
    const onLogout = vi.fn();
    render(<IdleLock onLogout={onLogout} />);
    advance(WARN_AT_MS);
    fireEvent.click(screen.getByRole("button", { name: "Stay signed in" }));
    expect(banner()).not.toBeInTheDocument();

    advance(WARN_AT_MS - 1);
    expect(banner()).not.toBeInTheDocument();
    expect(onLogout).not.toHaveBeenCalled();

    advance(60_001);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it("user activity before the warning postpones it", () => {
    render(<IdleLock onLogout={vi.fn()} />);
    advance(WARN_AT_MS - 1_000);
    fireEvent.keyDown(window);
    advance(1_000);
    expect(banner()).not.toBeInTheDocument();
    advance(WARN_AT_MS - 1_000);
    expect(banner()).toBeInTheDocument();
  });

  it("still signs out when the tab resumes inside the warning window after sleep", () => {
    const onLogout = vi.fn();
    render(<IdleLock onLogout={onLogout} />);
    advance(WARN_AT_MS - 1_000);
    // Wall clock jumps past the warn threshold while timers were suspended.
    act(() => {
      vi.setSystemTime(Date.now() + 30_000);
      window.dispatchEvent(new Event("focus"));
    });
    expect(banner()).toBeInTheDocument();
    advance(31_000);
    expect(onLogout).toHaveBeenCalledTimes(1);
  });
});
