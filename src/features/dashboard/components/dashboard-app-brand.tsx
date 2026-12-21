"use client";

import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { cn } from "@/core/utils/http.util";
import logoImage from "@/assets/images/red5logo.png";

type Props = {
  className?: string;
  collapsed?: boolean;
};

export function DashboardAppBrand({ className, collapsed }: Props) {
  const logoPx = collapsed ? 22 : 24;

  return (
    <Link
      href={routes.dashboard.projects}
      className={cn(
        "group/brand flex h-10 min-w-0 items-center gap-2.5 rounded-lg",
        "outline-none focus-visible:ring-2 focus-visible:ring-slate-300 dark:focus-visible:ring-slate-600",
        collapsed ? "size-9 justify-center gap-0" : "",
        className
      )}
    >
      <span
        className={cn(
          "flex shrink-0 items-center justify-center",
          collapsed ? "size-8" : "size-9"
        )}
      >
        <Image
          src={logoImage}
          alt="Red 5"
          width={logoPx}
          height={logoPx}
          className="object-contain"
          style={{ width: logoPx, height: logoPx }}
          priority
        />
      </span>

      {!collapsed && (
        <span
          className={cn(
            "flex min-w-0 items-baseline truncate leading-none",
            "text-[17px] font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50"
          )}
        >
          Red
          <span className="text-[color:var(--dash-accent,#0ea5e9)]">5</span>
        </span>
      )}

      {collapsed && <span className="sr-only">Red 5</span>}
    </Link>
  );
}