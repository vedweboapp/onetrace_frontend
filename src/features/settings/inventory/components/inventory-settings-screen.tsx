"use client";

import * as React from "react";
import { AlertTriangle, Boxes, FileText, Package, Wrench } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { dashboardFillPageFrameClassName } from "@/shared/config/dashboard-shell";
import { getApiErrorDisplayMessage, toastError, toastSuccess } from "@/shared/feedback/app-toast";
import { useSettingsPageTab } from "@/shared/hooks/use-settings-page-tab";
import { AppButton, AppTabs, type AppTabItem } from "@/shared/ui";
import {
  DEFAULT_INVENTORY_SETTINGS,
  fetchInventorySettings,
  saveInventorySettings,
  toInventorySettingsWritePayload,
} from "../api/inventory-settings.api";
import type { InventorySettings } from "../types/inventory-settings.types";
import { InventoryGeneralTab } from "./inventory-general-tab";
import { InventoryItemsTab } from "./inventory-items-tab";
import { InventoryQuotationsTab } from "./inventory-quotations-tab";
import { LabourRatesTab } from "./labour-rates-tab";

type TabId = "general" | "items" | "quotations" | "labourRates";
const TAB_IDS: readonly TabId[] = ["general", "items", "quotations", "labourRates"];

function isTabId(v: string): v is TabId {
  return (TAB_IDS as readonly string[]).includes(v);
}

export function InventorySettingsScreen() {
  const t = useTranslations("Dashboard.inventorySettings");
  const { activeTab: rawTab, setTab } = useSettingsPageTab("general");
  const activeTab: TabId = isTabId(rawTab) ? rawTab : "general";

  const [saved, setSaved] = React.useState<InventorySettings>(DEFAULT_INVENTORY_SETTINGS);
  const [draft, setDraft] = React.useState<InventorySettings>(DEFAULT_INVENTORY_SETTINGS);
  const [loading, setLoading] = React.useState(true);
  const [loadFailed, setLoadFailed] = React.useState(false);
  const [loadNonce, setLoadNonce] = React.useState(0);
  const [saving, setSaving] = React.useState(false);
  const [barcodeError, setBarcodeError] = React.useState<string | null>(null);
  const [labourRatesNonce, setLabourRatesNonce] = React.useState(0);

  React.useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchInventorySettings()
      .then((s) => {
        if (cancelled) return;
        setSaved(s);
        setDraft(s);
        setLoadFailed(false);
      })
      .catch(() => {
        if (cancelled) return;
        setSaved(DEFAULT_INVENTORY_SETTINGS);
        setDraft(DEFAULT_INVENTORY_SETTINGS);
        setLoadFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [loadNonce]);

  const dirty = React.useMemo(
    () =>
      JSON.stringify(toInventorySettingsWritePayload(draft)) !==
      JSON.stringify(toInventorySettingsWritePayload(saved)),
    [draft, saved],
  );

  const patch = React.useCallback((p: Partial<InventorySettings>) => {
    setDraft((prev) => ({ ...prev, ...p }));
    setBarcodeError(null);
  }, []);

  async function save() {
    if (draft.enable_barcode && !draft.barcode_field) {
      setBarcodeError(t("items.barcodeFieldRequired"));
      setTab("items");
      return;
    }
    if (draft.quote_validity_days < 1) {
      toastError(t("quotations.validityInvalid"));
      setTab("quotations");
      return;
    }
    setSaving(true);
    try {
      const next = await saveInventorySettings(draft);
      setSaved(next);
      setDraft(next);
      setLoadFailed(false);
      toastSuccess(t("savedToast"));
    } catch (err: unknown) {
      toastError(getApiErrorDisplayMessage(err, t("saveError")));
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    setDraft(saved);
    setBarcodeError(null);
  }

  const tabs = React.useMemo<AppTabItem[]>(() => {
    const withIcon = (Icon: typeof Boxes, label: string) => (
      <span className="inline-flex items-center gap-1.5">
        <Icon className="size-4 shrink-0" aria-hidden />
        {label}
      </span>
    );
    return [
      { id: "general", label: withIcon(Boxes, t("tabs.general")) },
      { id: "items", label: withIcon(Package, t("tabs.items")) },
      { id: "quotations", label: withIcon(FileText, t("tabs.quotations")) },
      { id: "labourRates", label: withIcon(Wrench, t("tabs.labourRates")) },
    ];
  }, [t]);

  const showSaveBar = dirty && activeTab !== "labourRates";

  return (
    <div className={cn(dashboardFillPageFrameClassName, "w-full")}>
      <div className="relative z-10 -mx-1 shrink-0 bg-white px-1 pb-3 pt-1 dark:bg-slate-950">
        <AppTabs
          tabs={tabs}
          value={activeTab}
          onValueChange={(id) => {
            setBarcodeError(null);
            setTab(id);
          }}
          ariaLabel={t("tabsAria")}
          className="min-w-0"
        />
      </div>

      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-y-contain pb-6 pt-1">
        <div className="mx-auto w-full max-w-5xl space-y-4">
          {loadFailed && activeTab !== "labourRates" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              <span className="inline-flex items-center gap-2">
                <AlertTriangle className="size-4 shrink-0" aria-hidden />
                {t("loadFallback")}
              </span>
              <AppButton type="button" variant="ghost" size="sm" onClick={() => setLoadNonce((n) => n + 1)}>
                {t("retry")}
              </AppButton>
            </div>
          ) : null}

          {dirty && activeTab === "labourRates" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
              <span>{t("unsavedElsewhere")}</span>
              <AppButton type="button" variant="primary" size="sm" loading={saving} onClick={() => void save()}>
                {t("save")}
              </AppButton>
            </div>
          ) : null}

          {loading && activeTab !== "labourRates" ? (
            <div className="space-y-4">
              <div className="h-10 w-72 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
              <div className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
              <div className="h-40 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800" />
            </div>
          ) : activeTab === "general" ? (
            <InventoryGeneralTab value={draft} onChange={patch} />
          ) : activeTab === "items" ? (
            <InventoryItemsTab value={draft} onChange={patch} barcodeError={barcodeError} />
          ) : activeTab === "quotations" ? (
            <InventoryQuotationsTab
              value={draft}
              onChange={patch}
              onManageLabourRates={() => setTab("labourRates")}
              labourRatesNonce={labourRatesNonce}
            />
          ) : (
            <LabourRatesTab onChanged={() => setLabourRatesNonce((n) => n + 1)} />
          )}
        </div>
      </div>

      {showSaveBar ? (
        <div className="-mx-1 shrink-0 border-t border-slate-200 bg-white/95 px-1 py-3 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3">
            <span className="text-sm text-slate-600 dark:text-slate-300">{t("unsavedChanges")}</span>
            <div className="flex items-center gap-2">
              <AppButton type="button" variant="secondary" size="sm" disabled={saving} onClick={discard}>
                {t("discard")}
              </AppButton>
              <AppButton type="button" variant="primary" size="sm" loading={saving} onClick={() => void save()}>
                {t("save")}
              </AppButton>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
