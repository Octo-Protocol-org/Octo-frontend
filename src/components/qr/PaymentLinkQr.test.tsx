import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import { PaymentLinkQr } from "./PaymentLinkQr";
import { qrFileName } from "@/lib/qrExport";

const URL_VALUE = "https://app.octo.dev/pay/ab12cd34ef";

// Module paths of a QR SVG: identical paths mean the image encodes the same data.
function qrPaths(markup: string): string[] {
  const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
  return Array.from(doc.querySelectorAll("path")).map((p) => p.getAttribute("d") ?? "");
}

describe("qrFileName", () => {
  it("keeps only safe characters", () => {
    expect(qrFileName("ab12CD", "png")).toBe("octo-payment-link-ab12cd.png");
    expect(qrFileName("../../etc/passwd", "svg")).toBe("octo-payment-link-etc-passwd.svg");
    expect(qrFileName(undefined, "png")).toBe("octo-payment-link.png");
  });
});

describe("PaymentLinkQr", () => {
  it("downloads an SVG that encodes the payment URL", async () => {
    let saved: Blob | null = null;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      saved = blob as Blob;
      return "blob:qr";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    render(<PaymentLinkQr value={URL_VALUE} name="ab12cd34ef" />);
    fireEvent.click(screen.getByRole("button", { name: "Download SVG" }));

    expect(click).toHaveBeenCalledOnce();
    expect(saved).not.toBeNull();
    const markup = await saved!.text();
    const expected = renderToStaticMarkup(<QRCodeSVG value={URL_VALUE} size={220} marginSize={4} />);
    expect(qrPaths(markup)).toEqual(qrPaths(expected));
    expect(qrPaths(markup).length).toBeGreaterThan(0);
  });

  it("offers PNG download and print", () => {
    render(<PaymentLinkQr value={URL_VALUE} />);
    expect(screen.getByRole("button", { name: "Download PNG" })).toBeInTheDocument();
    const print = vi.fn();
    vi.stubGlobal("print", print);
    fireEvent.click(screen.getByRole("button", { name: "Print" }));
    expect(print).toHaveBeenCalledOnce();
  });
});
