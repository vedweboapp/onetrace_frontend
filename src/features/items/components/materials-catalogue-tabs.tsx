"use client";

import { useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useTabOrderStorageKey } from "@/shared/hooks/use-tab-order-storage-key";
import { CustomizableAppTabs, type AppTabItem } from "@/shared/ui";
import { routes } from "@/shared/config/routes";

export type MaterialsCatalogueTabId = "items" | "composite" | "groups";

function resolveMaterialsTab(pathname: string): MaterialsCatalogueTabId {
  if (
    pathname === routes.dashboard.compositeItems ||
    pathname.startsWith(`${routes.dashboard.compositeItems}/`)
  ) {
    return "composite";
  }
  if (pathname === routes.dashboard.groups || pathname.startsWith(`${routes.dashboard.groups}/`)) {
    return "groups";
  }
  return "items";
}

export function MaterialsCatalogueTabs() {
  const t = useTranslations("Dashboard.materials");
  const pathname = usePathname();
  const router = useRouter();
  const tabsStorageKey = useTabOrderStorageKey("materialsCatalogue");

  const tabs: AppTabItem[] = [
    { id: "items", label: t("tabs.items") },
    { id: "composite", label: t("tabs.compositeItems") },
    { id: "groups", label: t("tabs.groups") },
  ];

  return (
    <div className="px-4 lg:px-5">
      <CustomizableAppTabs
        tabs={tabs}
        value={resolveMaterialsTab(pathname)}
        storageKey={tabsStorageKey}
        ariaLabel={t("tabs.aria")}
        panelIdPrefix="materials-catalogue-tab"
        className="mb-0 border-b-0"
        onValueChange={(id) => {
          if (id === "composite") router.push(routes.dashboard.compositeItems);
          else if (id === "groups") router.push(routes.dashboard.groups);
          else router.push(routes.dashboard.items);
        }}
      />
    </div>
  );
}
