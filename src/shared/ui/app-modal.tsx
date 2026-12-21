"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/core/utils/http.util";

const closeIconButtonClass = cn(
  "absolute right-3 top-3 z-10 inline-flex size-7 items-center justify-center rounded-lg outline-none transition sm:right-4 sm:top-4",
  "text-slate-500 hover:bg-slate-100 hover:text-slate-900",
  "focus-visible:ring-2 focus-visible:ring-slate-300 focus-visible:ring-offset-2 focus-visible:ring-offset-white",
  "disabled:pointer-events-none disabled:opacity-40",
  "dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:focus-visible:ring-slate-600 dark:focus-visible:ring-offset-slate-900",
);

const sizeClass = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-xl",
  "2xl": "max-w-2xl",
  "3xl": "max-w-3xl",
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
} as const;

export type AppModalSize = keyof typeof sizeClass;

export type AppModalProps = {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  titleId?: string;
  description?: React.ReactNode;
  descriptionId?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: AppModalSize;
  closeOnBackdrop?: boolean;
  isBusy?: boolean;
  /** Small “X” in the top-right; default on for all modals. */
  showCloseButton?: boolean;
  /** Accessible name for the close control (translate in forms if needed). */
  closeButtonAriaLabel?: string;
  className?: string;
  containerClassName?: string;
  zIndex?: number;
};

/**
 * Centered overlay dialog — consistent backdrop, rounding, typography.
 */
export function AppModal({
  open,
  onClose,
  title,
  titleId: titleIdProp,
  description,
  descriptionId: descriptionIdProp,
  children,
  footer,
  size = "md",
  closeOnBackdrop = true,
  isBusy = false,
  showCloseButton = true,
  closeButtonAriaLabel = "Close",
  className,
  containerClassName,
  zIndex,
}: AppModalProps) {
  const autoTitleId = React.useId();
  const autoDescId = React.useId();
  const titleId = titleIdProp ?? (title ? autoTitleId : undefined);
  const descriptionId = descriptionIdProp ?? (description ? autoDescId : undefined);

  React.useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy) onClose();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose, isBusy]);

  // Portaled outside `.dash-appearance-scope` — mirror Appearance attrs for field labels / required style.
  const appearanceAttrs = React.useMemo(() => {
    if (typeof document === "undefined") return {};
    const root = document.documentElement;
    return {
      "data-form-label": root.getAttribute("data-form-label") ?? undefined,
      "data-required-indicator": root.getAttribute("data-required-indicator") ?? undefined,
      "data-font-family": root.getAttribute("data-font-family") ?? undefined,
      "data-font-size": root.getAttribute("data-font-size") ?? undefined,
    } as React.HTMLAttributes<HTMLDivElement>;
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className={cn(
        "fixed inset-0 z-[9999999] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-[1px]",
        containerClassName,
      )}
      style={zIndex != null ? { zIndex } : undefined}
      role="presentation"
      onClick={() => (closeOnBackdrop && !isBusy ? onClose() : undefined)}
    >
      <div
        role="dialog"
        aria-modal
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
        className={cn(
          "app-modal dash-appearance-scope relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl",
          sizeClass[size],
          "dark:border-slate-700 dark:bg-slate-900",
          className,
        )}
        {...appearanceAttrs}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative shrink-0 px-6 pb-0 pt-6 sm:px-7 sm:pt-7">
          {showCloseButton ? (
            <button
              type="button"
              className={closeIconButtonClass}
              aria-label={closeButtonAriaLabel}
              disabled={isBusy}
              onClick={onClose}
            >
              <X className="size-3.5 shrink-0" strokeWidth={2} aria-hidden />
            </button>
          ) : null}
          {(title || description) ? (
            <div className={cn(showCloseButton && "pr-9 sm:pr-10")}>
              {title ? (
                <h2
                  id={titleId}
                  className={cn("text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50")}
                >
                  {title}
                </h2>
              ) : null}
              {description ? (
                <p
                  id={descriptionId}
                  className={cn(title ? "mt-2" : "", "text-sm text-slate-600 dark:text-slate-400")}
                >
                  {description}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-6 sm:px-7",
            title || description || showCloseButton ? "mt-5" : "pt-6 sm:pt-7",
            showCloseButton && !title && !description ? "pt-1" : "",
            footer ? "pb-2" : "pb-6 sm:pb-7",
          )}
        >
          {children}
        </div>
        {footer ? (
          <div className="shrink-0 border-t border-slate-100 px-6 py-4 sm:px-7 dark:border-slate-800">
            <div className="flex flex-wrap justify-end gap-2">{footer}</div>
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}
