"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";
import { useI18n } from "@/i18n/client";

/**
 * A button that opens a native modal dialog: a bottom sheet on phones, a centred card on larger screens.
 * The dialog keeps focus inside, closes on Escape, on the close button and on a tap outside, and gives
 * focus back to the button. Its content is the children (often a form).
 */
export function Sheet({
  trigger,
  label,
  children,
  className,
  triggerClassName = "text-button",
}: {
  trigger: ReactNode;
  /** The dialog's accessible name; defaults to the trigger text when that is a string. */
  label?: string;
  children: ReactNode;
  className?: string;
  triggerClassName?: string;
}) {
  const { t } = useI18n();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) node.showModal();
    if (!open && node.open) node.close();
  }, [open]);
  return (
    <div className={cn("sheet-host", className)}>
      <button
        type="button"
        className={triggerClassName}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          haptic();
          setOpen(true);
        }}
      >
        {trigger}
      </button>
      <dialog
        ref={dialog}
        className="sheet"
        aria-label={
          label ?? (typeof trigger === "string" ? trigger : undefined)
        }
        onClose={() => setOpen(false)}
        // Every action inside reloads the page with its own notice, so the sheet closes once a valid form is sent.
        onSubmit={() => {
          haptic("success");
          setOpen(false);
        }}
        onClick={(e) => {
          // A click on the backdrop lands on the dialog element itself.
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <div className="sheet-body">
          <div className="sheet-top">
            <span className="sheet-handle" aria-hidden />
            <button
              type="button"
              className="sheet-close"
              aria-label={t("sheet.close")}
              onClick={() => setOpen(false)}
            >
              <X size={18} aria-hidden />
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </div>
  );
}
