"use client";

import * as React from "react";
import { Pencil } from "lucide-react";
import { cn } from "@/core/utils/http.util";
import { surfaceInputClassName } from "@/shared/ui/field-primitives";

type InlineEditCellProps = {
  value: string;
  /** Rendered in read mode; defaults to `value` (or an em dash when empty). */
  display?: React.ReactNode;
  editLabel: string;
  disabled?: boolean;
  maxLength?: number;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  /** Applied on every keystroke (e.g. uppercase, digits only). */
  normalize?: (raw: string) => string;
  /** Return false to reject the draft (it reverts without saving). */
  validate?: (next: string) => boolean;
  align?: "left" | "right" | "center";
  inputClassName?: string;
  onSave: (next: string) => Promise<void>;
};

/** Click-to-edit table cell: Enter / blur saves, Escape cancels; reverts when the save fails. */
export function InlineEditCell({
  value,
  display,
  editLabel,
  disabled,
  maxLength,
  inputMode,
  normalize,
  validate,
  align = "left",
  inputClassName,
  onSave,
}: InlineEditCellProps) {
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState(value);
  const [saving, setSaving] = React.useState(false);

  const cancel = () => {
    setDraft(value);
    setEditing(false);
  };

  const commit = async () => {
    const next = draft.trim();
    if (!next || next === value.trim() || (validate && !validate(next))) {
      cancel();
      return;
    }
    setSaving(true);
    try {
      await onSave(next);
      setEditing(false);
    } catch {
      cancel();
    } finally {
      setSaving(false);
    }
  };

  const alignClass = align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left";

  if (editing) {
    return (
      <input
        type="text"
        autoFocus
        aria-label={editLabel}
        value={draft}
        maxLength={maxLength}
        inputMode={inputMode}
        disabled={saving}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => setDraft(normalize ? normalize(e.target.value) : e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            cancel();
          }
        }}
        className={cn(surfaceInputClassName, "h-8 w-full max-w-[8rem] tabular-nums", alignClass, inputClassName)}
      />
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      title={editLabel}
      onClick={() => {
        setDraft(value);
        setEditing(true);
      }}
      className={cn(
        "group/inline -mx-1.5 inline-flex max-w-full items-center gap-1.5 rounded-md px-1.5 py-1 text-sm text-slate-700 transition",
        "hover:bg-slate-100 disabled:pointer-events-none dark:text-slate-200 dark:hover:bg-slate-800",
        align === "right" && "flex-row-reverse",
      )}
    >
      <span className="truncate tabular-nums">{display ?? (value.trim() || "—")}</span>
      <Pencil
        className="size-3 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover/inline:opacity-100 group-focus-visible/inline:opacity-100"
        aria-hidden
      />
    </button>
  );
}
