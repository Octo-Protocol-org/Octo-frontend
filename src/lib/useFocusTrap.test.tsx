// #886: focus wrap-around, restore-on-unmount and the disabled path of useFocusTrap.
import { useRef } from "react";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useFocusTrap } from "./useFocusTrap";

function Trap({ enabled = true, bare = false }: { enabled?: boolean; bare?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, enabled);
  return bare ? (
    <div ref={ref} />
  ) : (
    <div ref={ref} tabIndex={-1}>
      <button>first</button>
      <input readOnly />
      <button>last</button>
    </div>
  );
}

function focusables() {
  const root = document.querySelector("div[tabindex]") as HTMLElement;
  return Array.from(root.querySelectorAll<HTMLElement>("button, input")) as HTMLElement[];
}

function key(target: HTMLElement | Document, key: string, shift = false) {
  target.dispatchEvent(new KeyboardEvent("keydown", { key, shiftKey: shift, bubbles: true, cancelable: true }));
}

describe("useFocusTrap", () => {
  it("focuses the first focusable element when enabled", () => {
    render(<Trap />);
    expect(focusables()[0]).toHaveFocus();
  });

  it("wraps Tab from the last element to the first", () => {
    render(<Trap />);
    const trio = focusables() as [HTMLElement, HTMLElement, HTMLElement];
    const [first, , last] = trio;
    last.focus();
    key(document, "Tab");
    expect(first).toHaveFocus();
  });

  it("wraps Shift+Tab from the first element to the last", () => {
    render(<Trap />);
    const trio = focusables() as [HTMLElement, HTMLElement, HTMLElement];
    const [first, , last] = trio;
    first.focus();
    key(document, "Tab", true);
    expect(last).toHaveFocus();
  });

  it("pulls focus back inside when Tab is pressed while focus is outside the trap", () => {
    render(<Trap />);
    const [first] = focusables() as HTMLElement[];
    (document.body as HTMLElement).focus();
    key(document, "Tab");
    expect(first).toHaveFocus();
  });

  it("moves focus to the last element on Shift+Tab from outside the trap", () => {
    render(<Trap />);
    const [, , last] = focusables() as HTMLElement[];
    (document.body as HTMLElement).focus();
    key(document, "Tab", true);
    expect(last).toHaveFocus();
  });

  it("keeps ordinary Tab navigation untouched inside the trap", () => {
    render(<Trap />);
    const [first, middle] = focusables() as [HTMLElement, HTMLElement];
    first.focus();
    key(document, "Tab");
    expect(middle).not.toHaveFocus();
    expect(first).toHaveFocus();
  });

  it("does nothing while disabled", () => {
    render(<Trap enabled={false} />);
    const [first] = focusables() as HTMLElement[];
    expect(first).not.toHaveFocus();
    key(document, "Tab");
    expect(document.activeElement).toBe(document.body);
  });

  it("restores focus to the previously focused element on unmount", () => {
    const outside = document.createElement("button");
    document.body.append(outside);
    try {
      outside.focus();
      const view = render(<Trap />);
      expect(outside).not.toHaveFocus();
      view.unmount();
      expect(outside).toHaveFocus();
    } finally {
      outside.remove();
    }
  });

  it("holds focus on the container and still blocks Tab when there are no focusable children", () => {
    const { container } = render(<Trap bare />);
    const root = container.firstElementChild as HTMLElement;
    expect(document.activeElement).toBe(root);
    const event = new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(root);
  });
});
