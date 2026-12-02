"use client";

import * as React from "react";
import type { AuditTrailUserRef } from "@/features/audit-trails/types/audit-trail.types";
import {
  auditTrailActorImageUrl,
  auditTrailActorInitials,
  auditTrailUserLabel,
} from "@/features/audit-trails/utils/audit-trail-display.util";
import { cn } from "@/core/utils/http.util";

type Props = {
  actor: AuditTrailUserRef | null | undefined;
  fallbackName: string;
  ip?: string | null;
  ipLabel?: string;
  className?: string;
  nameClassName?: string;
  size?: "sm" | "md";
};

export function AuditTrailActorChip({
  actor,
  fallbackName,
  ip,
  ipLabel,
  className,
  nameClassName,
  size = "sm",
}: Props) {
  const name = auditTrailUserLabel(actor) ?? fallbackName;
  const imageUrl = auditTrailActorImageUrl(actor);
  const initials = auditTrailActorInitials(actor, name);
  const avatarSize = size === "md" ? "size-8 text-[11px]" : "size-6 text-[10px]";
  const [imageFailed, setImageFailed] = React.useState(false);

  React.useEffect(() => {
    setImageFailed(false);
  }, [imageUrl]);

  return (
    <div className={cn("flex min-w-0 items-center gap-2", className)}>
      {imageUrl && !imageFailed ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote media host varies by env
        <img
          src={imageUrl}
          alt=""
          className={cn(
            "shrink-0 rounded-full object-cover ring-1 ring-slate-200 dark:ring-slate-700",
            avatarSize,
          )}
          onError={() => setImageFailed(true)}
        />
      ) : (
        <span
          aria-hidden
          className={cn(
            "inline-flex shrink-0 items-center justify-center rounded-full bg-slate-200 font-semibold uppercase text-slate-600 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700",
            avatarSize,
          )}
        >
          {initials}
        </span>
      )}
      <div className="min-w-0">
        <p className={cn("truncate font-medium text-slate-900 dark:text-slate-50", nameClassName)}>
          {name}
        </p>
        {ip ? (
          <p className="truncate text-xs text-slate-400">{ipLabel ?? ip}</p>
        ) : null}
      </div>
    </div>
  );
}
