import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "@/core/utils/http.util";

export function FormFieldRow({
  cols = "2",
  from = "md",
  labelTop = false,
  fullWidth = false,
  className,
  children,
}: {
  cols?: "1" | "2" | "3";
  /** When two columns kick in (use `xl` beside narrow map columns). */
  from?: "sm" | "md" | "lg" | "xl";
  /** Stack label above control in every cell (e.g. fulfilment subsections). */
  labelTop?: boolean;
  /** Let the grid stretch past the readable max width (wide screens otherwise cap it like detail pages). */
  fullWidth?: boolean;
  className?: string;
  children: ReactNode;
}) {
  const maxWidth = fullWidth
    ? undefined
    : cols === "3"
      ? "max-w-[88rem]"
      : cols === "1"
        ? "max-w-3xl"
        : "max-w-5xl";
  const twoCol =
    from === "xl"
      ? "grid-cols-1 xl:grid-cols-2"
      : from === "lg"
        ? "grid-cols-1 lg:grid-cols-2"
        : from === "md"
          ? "grid-cols-1 md:grid-cols-2"
          : "grid-cols-1 sm:grid-cols-2";

  return (
    <div className="form-fields-host">
      <div
        data-cols={cols}
        className={cn(
          "form-field-row grid w-full min-w-0 gap-x-8 gap-y-[var(--form-field-row-gap-y,1.625rem)]",
          maxWidth,
          labelTop && "form-field-row--label-top",
          cols === "1" && "grid-cols-1",
          cols === "2" && twoCol,
          cols === "3" && "grid-cols-1 md:grid-cols-2 xl:grid-cols-3",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** Use inside `FormFieldRow` when one control should span the full logical row. */
export function FormFieldSpanFull({ className, ...props }: ComponentPropsWithoutRef<"div">) {
  return <div className={cn("col-span-full", className)} {...props} />;
}
