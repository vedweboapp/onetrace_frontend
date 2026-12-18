"use client";

import * as React from "react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import type { QuotationDraft, QuotationDraftSection } from "@/features/quotations/types/quotation-draft.types";
import { QuotationSectionPartsLabourPanel } from "@/features/quotations/components/quotation-section-parts-labour-panel";
import { QuotationSectionPriceSummary } from "@/features/quotations/components/quotation-section-pricing-summary";
import { normalizeQuotationScopeBackHref } from "@/features/quotations/utils/quotation-block-scope.util";
import {
  readQuotationSectionScopeSession,
  writeQuotationSectionScopeSession,
} from "@/features/quotations/utils/quotation-section-scope.util";
import { EntityDetailLoadingSkeleton } from "@/shared/components/entity";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import { DetailPagePadding } from "@/shared/components/layout/detail-metric-card";
import { mergeUrlQueryParam } from "@/shared/utils/detail-from-list.util";
import { AppButton, AppTabs, SurfaceShell, surfaceTextareaClassName } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

type Props = {
  defaultBackHref: string;
};

type LeaveIntent = "idle" | "done" | "quickcreate";
type SectionView = "summary" | "parts";

export function QuotationSectionScopeDetailScreen({ defaultBackHref }: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const router = useRouter();
  const searchParams = useSearchParams();

  const sectionIdFromUrl = searchParams.get("section")?.trim() ?? "";
  const backHref = React.useMemo(
    () =>
      normalizeQuotationScopeBackHref(
        searchParams.get("back") ?? readQuotationSectionScopeSession()?.backHref,
        mergeUrlQueryParam(defaultBackHref, "tab", "pricing"),
      ),
    [searchParams, defaultBackHref],
  );

  const locale = useLocale();
  const loc = locale === "es" ? "es" : "en";
  const pathname = usePathname();
  const viewParam = searchParams.get("view");
  const view: SectionView =
    viewParam === "parts" || viewParam === "summary"
      ? viewParam
      : searchParams.get("pl_tab")
        ? "parts"
        : "summary";
  const setView = React.useCallback(
    (next: SectionView) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("view", next);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  const [ready, setReady] = React.useState(false);
  const [draft, setDraft] = React.useState<QuotationDraft | null>(null);
  const [sectionId, setSectionId] = React.useState("");
  const [readOnly, setReadOnly] = React.useState(false);

  const draftRef = React.useRef(draft);
  draftRef.current = draft;
  const sectionIdRef = React.useRef(sectionId);
  sectionIdRef.current = sectionId;
  const readOnlyRef = React.useRef(readOnly);
  readOnlyRef.current = readOnly;
  const backHrefRef = React.useRef(backHref);
  backHrefRef.current = backHref;
  const leaveIntentRef = React.useRef<LeaveIntent>("idle");

  const persistSession = React.useCallback(
    (nextDraft: QuotationDraft, pendingApply: boolean, entryDraft?: QuotationDraft) => {
      const session = readQuotationSectionScopeSession();
      writeQuotationSectionScopeSession({
        draft: nextDraft,
        entryDraft: entryDraft ?? session?.entryDraft ?? nextDraft,
        sectionId: sectionIdRef.current,
        backHref: session?.backHref ?? backHrefRef.current,
        readOnly: session?.readOnly ?? readOnlyRef.current,
        pendingApply: pendingApply && !(session?.readOnly ?? readOnlyRef.current),
      });
    },
    [],
  );

  React.useEffect(() => {
    const session = readQuotationSectionScopeSession();
    if (session) {
      setDraft(session.draft);
      setSectionId(sectionIdFromUrl || session.sectionId);
      setReadOnly(session.readOnly);
    }
    setReady(true);
  }, [sectionIdFromUrl]);

  // Discard working edits unless Done (or keep them while quick-creating an item).
  React.useEffect(() => {
    return () => {
      if (readOnlyRef.current) return;
      const latest = draftRef.current;
      if (!latest) return;
      const intent = leaveIntentRef.current;
      if (intent === "done") return;
      if (intent === "quickcreate") {
        persistSession(latest, false);
        return;
      }
      const session = readQuotationSectionScopeSession();
      const entry = session?.entryDraft ?? latest;
      persistSession(entry, false, entry);
    };
  }, [persistSession]);

  const section = React.useMemo(
    () => draft?.sections.find((s) => s.id === sectionId) ?? null,
    [draft, sectionId],
  );

  const patchSection = React.useCallback(
    (patch: Partial<QuotationDraftSection>) => {
      if (readOnlyRef.current) return;
      const current = draftRef.current;
      if (!current) return;
      const sid = sectionIdRef.current;
      const next: QuotationDraft = {
        sections: current.sections.map((s) => (s.id === sid ? { ...s, ...patch } : s)),
      };
      draftRef.current = next;
      setDraft(next);
      // Working session only — parent applies after Done.
      persistSession(next, false);
    },
    [persistSession],
  );

  function onDone() {
    leaveIntentRef.current = "done";
    const latest = draftRef.current;
    if (!latest) {
      router.push(backHref);
      return;
    }
    persistSession(latest, true);
    router.push(backHref);
  }

  const restoreFormDraft = React.useCallback(
    (saved: unknown) => {
      const s = saved as { draft?: QuotationDraft; sectionId?: string };
      if (s?.draft && Array.isArray(s.draft.sections)) {
        draftRef.current = s.draft;
        setDraft(s.draft);
        persistSession(s.draft, false);
      }
      if (typeof s?.sectionId === "string" && s.sectionId.trim()) {
        setSectionId(s.sectionId);
        sectionIdRef.current = s.sectionId;
      }
    },
    [persistSession],
  );

  const getFormDraft = React.useCallback(() => {
    leaveIntentRef.current = "quickcreate";
    const latest = draftRef.current;
    if (latest) persistSession(latest, false);
    return {
      draft: latest,
      sectionId: sectionIdRef.current,
    };
  }, [persistSession]);

  if (!ready) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <DetailPageHeader title={t("sectionScopeLoading")} titleLoading backHref={backHref} backAriaLabel={t("sectionScopeBackAria")} />
        <DetailPagePadding>
          <SurfaceShell>
            <EntityDetailLoadingSkeleton />
          </SurfaceShell>
        </DetailPagePadding>
      </div>
    );
  }

  if (!draft || !section) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <DetailPageHeader title={t("sectionScopeMissingTitle")} backHref={backHref} backAriaLabel={t("sectionScopeBackAria")} />
        <DetailPagePadding>
          <SurfaceShell className="p-6 text-sm text-slate-500 dark:text-slate-400">{t("sectionScopeMissingBody")}</SurfaceShell>
        </DetailPagePadding>
      </div>
    );
  }

  return (
    <div className="w-full shrink-0 pb-12">
      <DetailPageHeader
        title={section.name?.trim() || t("newSectionPlaceholder")}
        backHref={backHref}
        backAriaLabel={t("sectionScopeBackAria")}
        subtitle={t("sectionScopeSubtitle")}
        actions={
          <AppButton type="button" variant="primary" size="sm" onClick={onDone}>
            {readOnly ? t("sectionScopeBack") : t("sectionScopeDone")}
          </AppButton>
        }
      />

      <div className="border-b border-slate-200 px-4 dark:border-slate-800 sm:px-6">
        <AppTabs
          variant="module"
          tabs={[
            { id: "summary", label: t("sectionViewSummary") },
            { id: "parts", label: t("sectionLabourMaterials") },
          ]}
          value={view}
          onValueChange={(id) => {
            if (id === "summary" || id === "parts") setView(id);
          }}
          ariaLabel={t("sectionViewTabsAria")}
          panelIdPrefix="quotation-section-view"
          className="border-b-0"
        />
      </div>

      <DetailPagePadding>
        {view === "summary" ? (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="space-y-5">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t("sectionDescription")}
              </label>
              <textarea
                value={section.description ?? ""}
                disabled={readOnly}
                rows={8}
                className={cn(surfaceTextareaClassName, "min-h-[10rem] w-full rounded-md")}
                onChange={(e) => patchSection({ description: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t("sectionNotes")}
              </label>
              <textarea
                value={section.notes ?? ""}
                disabled={readOnly}
                rows={8}
                className={cn(surfaceTextareaClassName, "min-h-[10rem] w-full rounded-md")}
                onChange={(e) => patchSection({ notes: e.target.value })}
              />
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {t("sectionLabourMaterials")}
              </h3>
              <button
                type="button"
                onClick={() => setView("parts")}
                className="text-xs font-medium text-blue-600 hover:underline dark:text-blue-400"
              >
                {readOnly ? t("sectionViewOpenParts") : t("sectionViewEditParts")}
              </button>
            </div>
            <QuotationSectionPriceSummary section={section} locale={loc} />
          </div>
        </div>
        ) : (
          <div className="overflow-hidden border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
            <QuotationSectionPartsLabourPanel
              pins={section.section_pins ?? []}
              services={section.services ?? []}
              readOnly={readOnly}
              onPinsChange={(section_pins) => patchSection({ section_pins })}
              onServicesChange={(services) => patchSection({ services })}
              getFormDraft={readOnly ? undefined : getFormDraft}
              restoreFormDraft={readOnly ? undefined : restoreFormDraft}
              sectionForTotal={section}
            />
          </div>
        )}
      </DetailPagePadding>
    </div>
  );
}
