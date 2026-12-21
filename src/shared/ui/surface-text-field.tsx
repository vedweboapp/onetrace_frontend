"use client";

import * as React from "react";
import type { ReactNode } from "react";
import type { FieldValues, Path, UseFormRegister } from "react-hook-form";
import { cn } from "@/core/utils/http.util";
import {
  rhfSanitizeOnChange,
  type FieldInputKind,
} from "@/shared/form/field-input.util";
import { getMaxLengthForFieldKind } from "@/shared/form/field-max-length.util";
import { FieldErrorText, FieldGroup, surfaceInputClassName } from "./field-primitives";

export type SurfaceTextFieldProps<TFieldValues extends FieldValues> = {
  register: UseFormRegister<TFieldValues>;
  name: Path<TFieldValues>;
  id: string;
  label: ReactNode;
  /** Sanitization kind — `name` blocks digits + capitalizes; `email` lowercases. */
  kind?: Extract<
    FieldInputKind,
    "name" | "companyName" | "abbreviation" | "title" | "email" | "text" | "address" | "city"
  >;
  type?: "text" | "email";
  required?: boolean;
  disabled?: boolean;
  error?: string | null;
  /** When set, replaces the default `FieldErrorText` (e.g. duplicate-entry link). */
  errorNode?: ReactNode;
  autoComplete?: string;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
  maxLength?: number;
};

/**
 * Shared labeled text input with project-wide field sanitization
 * (name / title / email / text). Use instead of one-off capitalize handlers.
 */
export function SurfaceTextField<TFieldValues extends FieldValues>({
  register,
  name,
  id,
  label,
  kind = "text",
  type,
  required,
  disabled,
  error,
  errorNode,
  autoComplete,
  placeholder,
  className,
  inputClassName,
  maxLength,
}: SurfaceTextFieldProps<TFieldValues>) {
  const hasError = Boolean(error) || errorNode != null;
  const errId = hasError ? `${id}-error` : undefined;
  const inputType = type ?? (kind === "email" ? "email" : "text");
  const resolvedMaxLength = getMaxLengthForFieldKind(kind, maxLength);
  const registration = register(name, {
    onChange: rhfSanitizeOnChange(kind, { maxLength: resolvedMaxLength }),
  });

  const resolvedPlaceholder =
    placeholder ??
    (kind === "email"
      ? "name@company.com"
      : typeof label === "string" && label.trim()
        ? `Enter ${label.replace(/[*:]/g, "").trim().toLowerCase()}`
        : undefined);

  return (
    <FieldGroup label={label} htmlFor={id} required={required} className={className}>
      <input
        id={id}
        type={inputType}
        autoComplete={autoComplete}
        disabled={disabled}
        placeholder={resolvedPlaceholder}
        maxLength={resolvedMaxLength}
        aria-invalid={hasError ? true : undefined}
        aria-describedby={errId}
        className={cn(surfaceInputClassName, hasError && "border-red-500 dark:border-red-500", inputClassName)}
        {...registration}
      />
      {errorNode ?? <FieldErrorText id={errId}>{error}</FieldErrorText>}
    </FieldGroup>
  );
}
