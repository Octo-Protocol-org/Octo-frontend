"use client";

import { useEffect, useRef } from "react";
import { Sidebar } from "./Sidebar";
import { useFocusTrap } from "@/lib/useFocusTrap";
import type { User } from "@/lib/auth";

/**
 * Mobile sidebar overlay. Mounted only while open, so useFocusTrap moves focus in on mount
 * and restores it to the opener (the hamburger button) on unmount. Escape closes it.
 */
export function MobileMenu({
  id,
  user,
  blockNavigation,
  onClose,
}: {
  id: string;
  user?: User | null;
  blockNavigation?: (href: string) => boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div aria-hidden="true" className="fixed inset-0 z-20 bg-black/40 lg:hidden" onClick={onClose} />
      <div ref={ref} id={id} className="fixed inset-y-0 left-0 z-30 lg:hidden">
        <Sidebar user={user} blockNavigation={blockNavigation} className="h-full" />
      </div>
    </>
  );
}
