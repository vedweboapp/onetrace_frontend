import type { Metadata } from "next";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { InventorySettingsScreen } from "@/features/settings/inventory/components/inventory-settings-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("Dashboard.inventorySettings");
  return { title: t("metaTitle") };
}

export default function DashboardInventorySettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-2 p-6">
          <div className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          <div className="h-40 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
        </div>
      }
    >
      <InventorySettingsScreen />
    </Suspense>
  );
}
