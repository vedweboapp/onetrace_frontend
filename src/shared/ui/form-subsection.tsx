import type { ReactNode } from "react";
import { cn } from "@/core/utils/http.util";

/** Section heading on its own row; fields stack below (use with FormFieldRow). */
export function FormSubsection({
  title,
  children,
  className,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("form-subsection space-y-4", className)}>
      <h3 className="dashboard-form-section-title">{title}</h3>
      {children}
    </section>
  );
}
