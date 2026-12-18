"use client";

import { useRef } from "react";
import { toast } from "sonner";
import { QRCodeCanvas, QRCodeSVG } from "qrcode.react";
import { canvasToPngBlob, downloadBlob, qrFileName, svgMarkup } from "@/lib/qrExport";

/** Pixel size of the downloaded PNG: large enough for print and invoices. */
const PNG_SIZE = 1024;

const actionCls =
  "rounded-lg border border-border bg-surface-raised px-3 py-1.5 text-xs font-medium text-foreground hover:border-burgundy/50";

/** Scannable payment-link QR with PNG/SVG download and a print view; every output encodes `value`. */
export function PaymentLinkQr({ value, name }: { value: string; name?: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  function downloadSvg() {
    if (!svgRef.current) return;
    downloadBlob(new Blob([svgMarkup(svgRef.current)], { type: "image/svg+xml" }), qrFileName(name, "svg"));
  }

  async function downloadPng() {
    if (!canvasRef.current) return;
    try {
      downloadBlob(await canvasToPngBlob(canvasRef.current), qrFileName(name, "png"));
    } catch {
      toast.error("Could not create the image.");
    }
  }

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Print styles in globals.css show only this block on paper. */}
      <div className="print-area flex flex-col items-center gap-3">
        {/* Stays white in both themes, with a built-in quiet zone, so exports scan reliably. */}
        <div className="rounded-xl bg-white p-2">
          <QRCodeSVG ref={svgRef} value={value} size={220} marginSize={4} bgColor="#ffffff" fgColor="#000000" />
        </div>
        <p className="hidden max-w-md break-all text-center font-mono text-sm text-black print:block">{value}</p>
      </div>
      {/* Off-screen high-resolution copy used only for the PNG export. */}
      <QRCodeCanvas
        ref={canvasRef}
        value={value}
        size={PNG_SIZE}
        marginSize={4}
        bgColor="#ffffff"
        fgColor="#000000"
        aria-hidden
        className="hidden"
      />
      <p className="max-w-xs text-center text-xs text-muted print:hidden">
        Scan with a phone camera to open this payment link.
      </p>
      <div className="flex flex-wrap justify-center gap-2 print:hidden">
        <button type="button" onClick={downloadPng} className={actionCls}>Download PNG</button>
        <button type="button" onClick={downloadSvg} className={actionCls}>Download SVG</button>
        <button type="button" onClick={() => window.print()} className={actionCls}>Print</button>
      </div>
    </div>
  );
}
