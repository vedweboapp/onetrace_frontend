"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";

export function EmailTemplateDefaultBadge() {
  const t = useTranslations("Dashboard.emailTemplates");
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
      <Star className="size-3 fill-current" aria-hidden />
      {t("default")}
    </span>
  );
}
