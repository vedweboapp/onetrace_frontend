"use client";

import * as React from "react";
import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { routes } from "@/shared/config/routes";
import { cn } from "@/core/utils/http.util";
import { formatCompactBrandName, useOrgBrandStore } from "@/shared/brand/org-brand.store";
import logoImage from "@/assets/images/red5logo.png";

type Props = {
  className?: string;
  collapsed?: boolean;
};

export function DashboardAppBrand({ className, collapsed }: Props) {
  const logo = useOrgBrandStore((s) => s.logo);
  const name = useOrgBrandStore((s) => s.name);
  const [failedLogo, setFailedLogo] = React.useState<string | null>(null);

  const logoPx = collapsed ? 24 : 28;
  const activeLogo = logo && logo !== failedLogo ? logo : null;
  const displayName = formatCompactBrandName(name);
  const fullName = name?.trim() || "Company";

  return (
    <Link
      href={routes.dashboard.projects}
      title={fullName}
      className={cn(
        "group/brand flex h-10 min-w-0 items-center gap-2.5 rounded-lg",
        "outline-none focus-visible:ring-2 focus-visible:ring-slate-300 dark:focus-visible:ring-slate-600",
        collapsed ? "size-9 justify-center gap-0" : "",
        className,
      )}
    >
      <span
        className={cn(
          "flex shrink-0 items-center justify-center overflow-hidden rounded-md",
          collapsed ? "size-8" : "size-9",
        )}
      >
        {activeLogo ? (
          // eslint-disable-next-line @next/next/no-img-element -- dynamic org logo URL from backend
          <img
            src={activeLogo}
            alt={fullName}
            width={logoPx}
            height={logoPx}
            onError={() => setFailedLogo(activeLogo)}
            className="object-contain"
            style={{ width: logoPx, height: logoPx }}
          />
        ) : (
          <Image
            src={logoImage}
            alt={fullName}
            width={logoPx}
            height={logoPx}
            className="object-contain"
            style={{ width: logoPx, height: logoPx }}
            priority
          />
        )}
      </span>

      {!collapsed && displayName ? (
        <span
          className={cn(
            "min-w-0 truncate leading-none",
            "text-[16px] font-bold tracking-[-0.02em] text-slate-900 dark:text-slate-50",
          )}
        >
          {displayName}
        </span>
      ) : null}

      {collapsed && <span className="sr-only">{fullName}</span>}
    </Link>
  );
}
