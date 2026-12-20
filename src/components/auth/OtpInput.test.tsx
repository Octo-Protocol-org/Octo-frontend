// #879: lock in OtpInput's keyboard, paste and focus behaviour.
import { useState } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OtpInput } from "./OtpInput";

const CODE = "123456";

function Harness({ initial = "" }: { initial?: string }) {
  const [code, setCode] = useState(initial);
  return <OtpInput value={code} onChange={setCode} />;
}

function boxes() {
  return screen.getAllByRole("textbox") as HTMLInputElement[];
}

function box(i: number) {
  return boxes()[i]!;
}

function renderTyped(initial: string) {
  const spy = vi.fn();
  const Test = () => {
    const [code, setCode] = useState(initial);
    return <OtpInput value={code} onChange={(v) => { setCode(v); spy(v); }} />;
  };
  render(<Test />);
  return { spy };
}

describe("OtpInput typing", () => {
  it("fills each box in order as digits are typed box by box", async () => {
    const user = userEvent.setup();
    const { spy } = renderTyped("");
    for (let i = 0; i < 6; i++) {
      await user.click(box(i));
      await user.type(box(i), String(i + 1));
    }
    expect(boxes().map((b) => b.value)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(spy).toHaveBeenLastCalledWith("123456");
  });

  // React flushes the re-render after the event, so give the focus move a tick to land.
  // A second change in the same batch proves the focus move: React's controlled-input state
  // restore can re-focus the box that just received the digit until that flush completes.
  it("auto-advances focus to the next box once a digit lands", async () => {
    render(<Harness />);
    await act(async () => {
      box(0).focus();
      fireEvent.change(box(0), { target: { value: "7" } });
      fireEvent.change(document.activeElement as HTMLElement, { target: { value: "8" } });
    });
    expect(document.activeElement).toHaveAttribute("aria-label", "Digit 2 of 6");
  });

  it("places the typed digit in the focused box, not an earlier empty one", async () => {
    const user = userEvent.setup();
    const { spy } = renderTyped("12");
    await user.click(box(2));
    await user.type(box(2), "9");
    expect(spy).toHaveBeenLastCalledWith("129");
  });

  it("keeps the last digit when a box receives more than one character", async () => {
    const user = userEvent.setup();
    const { spy } = renderTyped("");
    await user.click(box(0));
    await user.type(box(0), "7");
    expect(spy).toHaveBeenLastCalledWith("7");
  });

  it("ignores non-digit keystrokes without changing the code", async () => {
    const user = userEvent.setup();
    const { spy } = renderTyped("1");
    await user.click(box(1));
    await user.type(box(1), "abc-");
    expect(spy).not.toHaveBeenCalled();
    expect(boxes().map((b) => b.value)).toEqual(["1", "", "", "", "", ""]);
  });
});

describe("OtpInput paste", () => {
  function paste(target: HTMLElement, text: string) {
    fireEvent.paste(target, { clipboardData: { getData: () => text } });
  }

  it("fills all six boxes from a full code paste", () => {
    const { spy } = renderTyped("");
    paste(box(0), CODE);
    expect(spy).toHaveBeenLastCalledWith(CODE);
  });

  it("fills only the boxes a partial paste provides", () => {
    const { spy } = renderTyped("");
    paste(box(3), "45");
    expect(spy).toHaveBeenLastCalledWith("45");
  });

  it("lets typing continue right after a multi-digit paste", async () => {
    const user = userEvent.setup();
    const { spy } = renderTyped("");
    await act(async () => {
      paste(box(0), "12");
    });
    await user.click(box(2));
    await user.type(box(2), "3");
    expect(spy).toHaveBeenLastCalledWith("123");
  });

  it("drops non-digit characters from pasted text", () => {
    const { spy } = renderTyped("");
    paste(box(0), "1a2b3");
    expect(spy).toHaveBeenLastCalledWith("123");
  });

  it("ignores a paste containing no digits at all", () => {
    const { spy } = renderTyped("12");
    paste(box(2), "no digits here");
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("OtpInput navigation keys", () => {
  async function setup(initial: string) {
    const user = userEvent.setup();
    const state = renderTyped(initial);
    return { user, ...state };
  }

  it("moves focus with ArrowLeft, ArrowRight, Home and End", async () => {
    const { user } = await setup("123456");
    await user.click(box(1));
    await user.keyboard("[ArrowRight]");
    expect(document.activeElement).toBe(box(2));
    await user.keyboard("[ArrowLeft]");
    expect(document.activeElement).toBe(box(1));
    await user.keyboard("[End]");
    expect(document.activeElement).toBe(box(5));
    await user.keyboard("[Home]");
    expect(document.activeElement).toBe(box(0));
  });

  it("clamps navigation at both ends of the row", async () => {
    const { user } = await setup("123456");
    await user.click(box(0));
    await user.keyboard("[ArrowLeft]");
    expect(document.activeElement).toBe(box(0));
    await user.click(box(5));
    await user.keyboard("[ArrowRight]");
    expect(document.activeElement).toBe(box(5));
  });

  it("navigation keys never change the value", async () => {
    const { user, spy } = await setup("123456");
    spy.mockClear();
    await user.click(box(0));
    await user.keyboard("[ArrowRight][ArrowLeft][Home][End]");
    expect(spy).not.toHaveBeenCalled();
    expect(boxes().map((b) => b.value)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });
});

describe("OtpInput deletion keys", () => {
  async function setup(initial: string) {
    const user = userEvent.setup();
    const state = renderTyped(initial);
    return { user, ...state };
  }

  it("Backspace clears the focused box and keeps focus there", async () => {
    const { user, spy } = await setup("123456");
    await user.click(box(2));
    await user.keyboard("[Backspace]");
    expect(spy).toHaveBeenLastCalledWith("12456");
    expect(document.activeElement).toBe(box(2));
  });

  it("Backspace on an empty box moves left and clears that box", async () => {
    const { user, spy } = await setup("12");
    await user.click(box(2));
    await user.keyboard("[Backspace]");
    expect(spy).toHaveBeenLastCalledWith("1");
    expect(document.activeElement).toBe(box(1));
    await user.keyboard("[Backspace]");
    expect(spy).toHaveBeenLastCalledWith("");
    expect(document.activeElement).toBe(box(0));
  });

  it("Backspace in the first box does nothing when it is empty", async () => {
    const { user, spy } = await setup("");
    await user.click(box(0));
    await user.keyboard("[Backspace]");
    expect(spy).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(box(0));
  });

  it("Delete clears the focused box without moving focus", async () => {
    const { user, spy } = await setup("123456");
    await user.click(box(1));
    await user.keyboard("[Delete]");
    expect(spy).toHaveBeenLastCalledWith("13456");
    expect(document.activeElement).toBe(box(1));
  });

  it("Delete on an empty box changes nothing", async () => {
    const { user, spy } = await setup("12");
    await user.click(box(3));
    await user.keyboard("[Delete]");
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("OtpInput focus redirect and state", () => {
  it("redirects focus to the first empty box when a later box is focused", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(box(3));
    expect(document.activeElement).toBe(box(0));
  });

  it("keeps focus when the focused box is the first empty one", async () => {
    const user = userEvent.setup();
    render(<Harness initial="12" />);
    await user.click(box(2));
    expect(document.activeElement).toBe(box(2));
  });

  it("disables every box when disabled", () => {
    render(<OtpInput value="123456" onChange={() => {}} disabled />);
    for (const input of boxes()) expect(input).toBeDisabled();
  });

  it("exposes one labelled group and per-digit labels", () => {
    render(<Harness />);
    expect(screen.getByRole("group")).toBeInTheDocument();
    expect(screen.getByText("Verification code")).toBeInTheDocument();
    expect(screen.getByLabelText("Digit 1 of 6")).toBeInTheDocument();
    expect(screen.getByLabelText("Digit 6 of 6")).toBeInTheDocument();
  });

  it("announces validity and description on the first box only", () => {
    render(
      <OtpInput value="" onChange={() => {}} aria-invalid="true" aria-describedby="otp-error" />,
    );
    expect(box(0)).toHaveAttribute("aria-invalid", "true");
    expect(box(0)).toHaveAttribute("aria-describedby", "otp-error");
    expect(box(1)).not.toHaveAttribute("aria-invalid");
    expect(box(1)).not.toHaveAttribute("aria-describedby");
  });
});
