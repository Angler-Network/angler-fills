"use client";

import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

type DialogProps = {
  /** The id of the dialog's title, which names it for a screen reader. */
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
};

const noSubscribe = () => () => undefined;

/** True once on the client: the portal needs `document.body`, which the server has not. */
function useClient(): boolean {
  return useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
}

/**
 * A modal dialog drawn on `document.body`, so no ancestor with a backdrop filter or a transform (the sticky top bar has
 * both) becomes its containing block and clips it. Centred from `sm` up, a sheet at the foot of a phone screen. It keeps
 * the focus inside, closes on Escape and on a click outside, stops the page behind it from scrolling, and gives the
 * focus back to what opened it.
 */
export function Dialog({ labelledBy, onClose, children }: DialogProps) {
  const client = useClient();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (!client) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    const first = panel.current?.querySelector<HTMLElement>(FOCUSABLE);
    (first ?? panel.current)?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
        return;
      }
      if (event.key !== "Tab" || panel.current === null) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const [head] = items;
      const tail = items.at(-1);
      if (head === undefined || tail === undefined) return;
      if (event.shiftKey && document.activeElement === head) {
        event.preventDefault();
        tail.focus();
      } else if (!event.shiftKey && document.activeElement === tail) {
        event.preventDefault();
        head.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      // The opener can sit in the sticky top bar, inside the page's scroll padding: a plain focus would scroll the page.
      opener?.focus({ preventScroll: true });
    };
  }, [client]);

  if (!client) return null;
  return createPortal(
    <div
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
        className="max-h-[calc(100dvh-2rem)] w-full overflow-y-auto overscroll-contain rounded-t-3xl border border-b-0 border-app-hairline-strong bg-app-dialog p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] whitespace-normal outline-none shadow-card sm:max-w-sm sm:rounded-card sm:border-b sm:pb-4"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
