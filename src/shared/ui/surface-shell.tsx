import type { ReactNode } from "react";
import { cn } from "@/core/utils/http.util";

export function SurfaceShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        // Default: seamless page surface (no floating child card). Lists/details add borders as needed.
        "overflow-hidden rounded-none border-0 bg-transparent shadow-none ring-0",
        "dark:bg-transparent",
        // Detail pages pass overflow-visible so only the dashboard main pane scrolls.
        className,
      )}
    >
      {children}
    </div>
  );
}
