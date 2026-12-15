"use client";

import { type ReactNode, useEffect } from "react";
import { Button } from "@/components/ui/button";

type ArmSheetProps = {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  /** What the sticky button says: the one thing this screen does with the rule (arm it, or in demo mode replay a headline). */
  label: string;
  /** The rule is armed: the button then opens the panel that disarms it. */
  armed: boolean;
  children: ReactNode;
};

/**
 * The arm card in the page from a tablet up. On a phone it is a sheet over the bottom of the screen, behind a sticky
 * button, so the card is not 2,000 px down the page.
 */
export function ArmSheet({ open, onOpen, onClose, label, armed, children }: ArmSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <>
      {open && (
        <button
          type="button"
          aria-label="Close the arm card"
          onClick={onClose}
          className="fixed inset-0 z-20 bg-black/50 md:hidden"
        />
      )}
      <div
        id="arm-sheet"
        className={
          open
            ? "max-md:fixed max-md:inset-x-0 max-md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] max-md:z-30 max-md:max-h-[85vh] max-md:overflow-y-auto max-md:rounded-t-card max-md:bg-app-card"
            : "max-md:hidden"
        }
      >
        <div className="flex justify-end px-4 pt-2 md:hidden">
          <button type="button" onClick={onClose} className="h-8 px-2 text-control text-app-muted hover:text-app-ink">
            Close
          </button>
        </div>
        {children}
      </div>
      {!open && (
        <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-10 border-t border-app-hairline bg-app-card p-3 md:hidden">
          <Button
            type="button"
            variant="primary"
            fullWidth
            aria-expanded={false}
            aria-controls="arm-sheet"
            onClick={onOpen}
          >
            {armed ? "Armed: open the arm card" : label}
          </Button>
        </div>
      )}
    </>
  );
}
