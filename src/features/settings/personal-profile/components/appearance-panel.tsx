"use client";

import * as React from "react";
import { useTheme } from "@teispace/next-themes";
import { useSyncExternalStore } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname as useNextPathname } from "next/navigation";
import { stripLocaleSegmentsFromPathname } from "@/i18n/locale-path";
import { routing } from "@/i18n/routing";
import {
  ACCENT_ORDER,
  RECOMMENDED_DASHBOARD_APPEARANCE,
  DETAIL_ROW_LINE_STYLE_ORDER,
  DETAIL_ROW_LINE_WIDTH_ORDER,
  FONT_FAMILY_ORDER,
  FONT_SIZE_PX_OPTIONS,
  FORM_LABEL_ALIGN_ORDER,
  FORM_LABEL_PLACEMENT_ORDER,
  REQUIRED_INDICATOR_ORDER,
  SIDEBAR_LAYOUT_ORDER,
  useDashboardAppearanceStore,
  type DashboardAccentId,
  type DashboardFontFamily,
  type DashboardSidebarLayout,
  type DetailRowLineStyle,
  type DetailRowLineWidth,
  type FormLabelAlign,
  type FormLabelPlacement,
  type RequiredFieldIndicator,
} from "@/features/settings/personal-profile/store/dashboard-appearance.store";
import { ACCENT_HEX, accentOnAccentHex } from "@/features/dashboard/utils/accent-hex.util";
import { useShallow } from "zustand/react/shallow";
import { AppButton, CheckmarkSelect } from "@/shared/ui";
import { cn } from "@/core/utils/http.util";
import { AlignLeft, AlignRight, Check, LayoutPanelLeft, LayoutPanelTop, Moon, PanelRight, RotateCcw, Sun } from "lucide-react";
import { useAuthStore } from "@/features/auth/store/auth.store";
import { updatePersonalProfile } from "../api/personal-profile.api";
import {
  buildApiAppearancePreferences,
  captureAppearanceStoreSnapshot,
  type AppearanceStoreSlice,
  type ApiAppearancePreferences,
} from "../utils/appearance-preferences.util";
import { toastSuccess, toastApiError } from "@/shared/feedback/app-toast";
import { DEFAULT_TAB_LAYOUTS } from "@/shared/config/default-tab-layouts";
import { useTabLayoutsStore } from "@/shared/store/tab-layouts.store";

function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

function normalizeHex(raw: string): string {
  const t = raw.trim();
  if (!t) return "#111111";
  const h = t.startsWith("#") ? t : `#${t}`;
  if (h.length === 4) {
    return `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`.toLowerCase();
  }
  return h.slice(0, 7).toLowerCase();
}

function isValidHex(v: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(v);
}

function SectionShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
      <h2 className="px-5 pt-4 pb-1 text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
      <div className="divide-y divide-slate-100 px-5 dark:divide-slate-800/80">{children}</div>
    </section>
  );
}

function SettingRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 py-3.5 sm:grid-cols-[11rem_minmax(0,1fr)] sm:items-center sm:gap-6">
      <p className="text-sm text-slate-600 dark:text-slate-300">{label}</p>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

function ChoiceChip({
  active,
  onClick,
  children,
  className,
  disabled = false,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-2 rounded-md border px-3 text-sm font-medium transition",
        active
          ? "border-[color:var(--dash-accent)] bg-[color:var(--dash-accent)]/10 text-[color:var(--dash-accent)]"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
        disabled && "pointer-events-none cursor-default opacity-70",
        className,
      )}
    >
      {children}
    </button>
  );
}

function LayoutCard({
  active,
  onClick,
  title,
  icon,
  disabled = false,
}: {
  active: boolean;
  onClick: () => void;
  title: string;
  icon: React.ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-11 items-center gap-2.5 rounded-md border px-3 text-left text-sm font-medium transition",
        active
          ? "border-[color:var(--dash-accent)] bg-[color:var(--dash-accent)]/10 text-[color:var(--dash-accent)]"
          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300",
        disabled && "pointer-events-none cursor-default opacity-70",
      )}
    >
      {icon}
      <span className="truncate">{title}</span>
    </button>
  );
}

export type AppearancePanelHandle = {
  submit: () => Promise<void>;
  cancel: () => void;
};

type AppearancePanelProps = {
  isEditing: boolean;
  isSaving: boolean;
  setIsSaving: (v: boolean) => void;
  onSaved?: () => void;
  /** Preserve server error_message when patching preferences. */
  initialErrorMessage?: ApiAppearancePreferences["error_message"];
};

type AppearanceEditSnapshot = {
  store: AppearanceStoreSlice;
  themeMode: "light" | "dark";
  language: string;
  hexDraft: string;
};

export const AppearancePanel = React.forwardRef<AppearancePanelHandle, AppearancePanelProps>(
  function AppearancePanel(
    { isEditing, isSaving, setIsSaving, onSaved, initialErrorMessage },
    ref,
  ) {
    const [isMounted, setIsMounted] = React.useState(false);
    React.useEffect(() => {
      setIsMounted(true);
    }, []);

    const t = useTranslations("Dashboard.appearance");
    const tProfile = useTranslations("Dashboard.settingsPersonalProfile");
    const { theme, setTheme } = useTheme();
    const mounted = useIsClient();
    const locale = useLocale();
    const nextPathname = useNextPathname();
    const colorInputRef = React.useRef<HTMLInputElement>(null);
    const userId = useAuthStore((s) => s.user?.id);
    const snapshotRef = React.useRef<AppearanceEditSnapshot | null>(null);
    const [draftLanguage, setDraftLanguage] = React.useState(locale);

    const {
      accentKind,
      accent,
      customAccentHex,
      fontFamily,
      fontSize,
      sidebarLayout,
      formLabelPlacement,
      formLabelAlign,
      requiredIndicator,
      detailRowLineWidth,
      detailRowLineStyle,
      setAccentPreset,
      setAccentCustom,
      setFontFamily,
      setFontSize,
      setSidebarLayout,
      setFormLabelPlacement,
      setFormLabelAlign,
      setRequiredIndicator,
      setDetailRowLineWidth,
      setDetailRowLineStyle,
    } = useDashboardAppearanceStore(
      useShallow((s) => ({
        accentKind: s.accentKind,
        accent: s.accent,
        customAccentHex: s.customAccentHex,
        fontFamily: s.fontFamily,
        fontSize: s.fontSize,
        sidebarLayout: s.sidebarLayout,
        formLabelPlacement: s.formLabelPlacement,
        formLabelAlign: s.formLabelAlign,
        requiredIndicator: s.requiredIndicator,
        detailRowLineWidth: s.detailRowLineWidth,
        detailRowLineStyle: s.detailRowLineStyle,
        setAccentPreset: s.setAccentPreset,
        setAccentCustom: s.setAccentCustom,
        setFontFamily: s.setFontFamily,
        setFontSize: s.setFontSize,
        setSidebarLayout: s.setSidebarLayout,
        setFormLabelPlacement: s.setFormLabelPlacement,
        setFormLabelAlign: s.setFormLabelAlign,
        setRequiredIndicator: s.setRequiredIndicator,
        setDetailRowLineWidth: s.setDetailRowLineWidth,
        setDetailRowLineStyle: s.setDetailRowLineStyle,
      })),
    );

    const [hexDraft, setHexDraft] = React.useState(customAccentHex);

    React.useEffect(() => {
      setHexDraft(customAccentHex);
    }, [customAccentHex]);

    React.useEffect(() => {
      if (!isEditing) setDraftLanguage(locale);
    }, [isEditing, locale]);

    const captureSnapshot = React.useCallback((): AppearanceEditSnapshot => {
      const store = useDashboardAppearanceStore.getState();
      return {
        store: captureAppearanceStoreSnapshot({
          accentKind: store.accentKind,
          accent: store.accent,
          customAccentHex: store.customAccentHex,
          fontFamily: store.fontFamily,
          fontSize: store.fontSize,
          sidebarLayout: store.sidebarLayout,
          formLabelPlacement: store.formLabelPlacement,
          formLabelAlign: store.formLabelAlign,
          requiredIndicator: store.requiredIndicator,
          detailRowLineWidth: store.detailRowLineWidth,
          detailRowLineStyle: store.detailRowLineStyle,
        }),
        themeMode: (theme === "dark" ? "dark" : "light") as "light" | "dark",
        language: locale,
        hexDraft: customAccentHex,
      };
    }, [theme, locale, customAccentHex]);

    React.useEffect(() => {
      if (isEditing) {
        snapshotRef.current = captureSnapshot();
        setDraftLanguage(locale);
      }
      // Capture once when entering edit mode.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isEditing]);

    const restoreSnapshot = React.useCallback(() => {
      const snap = snapshotRef.current;
      if (!snap) return;
      useDashboardAppearanceStore.setState((state) => ({
        ...state,
        ...snap.store,
      }));
      setTheme(snap.themeMode);
      setHexDraft(snap.hexDraft);
      setDraftLanguage(snap.language);
    }, [setTheme]);

    const navigateToLocale = React.useCallback(
      (nextLocale: string) => {
        if (nextLocale === locale) return;
        const bare = stripLocaleSegmentsFromPathname(nextPathname);
        const path = bare === "/" ? "" : bare;
        const suffix =
          typeof window !== "undefined"
            ? `${window.location.search}${window.location.hash}`
            : "";
        window.location.assign(`/${nextLocale}${path}${suffix}`);
      },
      [locale, nextPathname],
    );

    const submit = React.useCallback(async () => {
      if (!userId || isSaving) return;
      setIsSaving(true);
      try {
        const store = useDashboardAppearanceStore.getState();
        const themeMode = (theme === "dark" ? "dark" : "light") as "light" | "dark";
        const preferences = buildApiAppearancePreferences({
          store: {
            accentKind: store.accentKind,
            accent: store.accent,
            customAccentHex: store.customAccentHex,
            fontFamily: store.fontFamily,
            fontSize: store.fontSize,
            sidebarLayout: store.sidebarLayout,
            formLabelPlacement: store.formLabelPlacement,
            formLabelAlign: store.formLabelAlign,
            requiredIndicator: store.requiredIndicator,
            detailRowLineWidth: store.detailRowLineWidth,
            detailRowLineStyle: store.detailRowLineStyle,
          },
          themeMode,
          language: draftLanguage,
          errorMessage: initialErrorMessage,
          tabLayouts: {
            ...DEFAULT_TAB_LAYOUTS,
            ...(useTabLayoutsStore.getState().apiPreferencesCache?.tab_layouts ?? {}),
            ...useTabLayoutsStore.getState().layouts,
          },
        });

        await updatePersonalProfile(String(userId), {
          appearance_settings: {
            preferences,
          },
        });
        useTabLayoutsStore.getState().setApiPreferencesCache(preferences);

        toastSuccess(tProfile("appearanceSavedToast"));
        snapshotRef.current = null;
        onSaved?.();
        if (draftLanguage !== locale) {
          navigateToLocale(draftLanguage);
        }
      } catch (err) {
        toastApiError(err, tProfile("loadError"));
      } finally {
        setIsSaving(false);
      }
    }, [
      userId,
      isSaving,
      setIsSaving,
      theme,
      draftLanguage,
      initialErrorMessage,
      onSaved,
      locale,
      navigateToLocale,
      tProfile,
    ]);

    React.useImperativeHandle(
      ref,
      () => ({
        submit,
        cancel: () => {
          restoreSnapshot();
        },
      }),
      [submit, restoreSnapshot],
    );

    const languageOptions = React.useMemo(
      () => routing.locales.map((loc) => ({ value: loc, label: t(`languages.${loc}`) })),
      [t],
    );

    const fontOptions = React.useMemo(
      () => FONT_FAMILY_ORDER.map((id) => ({ value: id, label: t(`fonts.${id}`) })),
      [t],
    );

    const fontSizeOptions = React.useMemo(
      () =>
        FONT_SIZE_PX_OPTIONS.map((px) => ({
          value: String(px),
          label: t("fontSizeOption", { px }),
        })),
      [t],
    );

    function handleApplyCustom() {
      if (!isEditing) return;
      const n = normalizeHex(hexDraft);
      if (isValidHex(n)) setAccentCustom(n);
      else setHexDraft(customAccentHex);
    }

    const layoutIcons: Record<DashboardSidebarLayout, React.ReactNode> = {
      lithium: <LayoutPanelLeft className="size-4" strokeWidth={1.75} />,
      hydrogen: <LayoutPanelTop className="size-4" strokeWidth={1.75} />,
      boron: <PanelRight className="size-4" strokeWidth={1.75} />,
    };

    const canEdit = isEditing && !isSaving;

    function handleRestoreRecommended() {
      if (!canEdit) return;
      useDashboardAppearanceStore.getState().resetToRecommended();
      setHexDraft(RECOMMENDED_DASHBOARD_APPEARANCE.customAccentHex);
      setTheme("light");
    }

    return (
      <div
        className={cn(
          "w-full max-w-4xl space-y-4 pb-10 transition-opacity duration-500",
          isMounted ? "opacity-100" : "opacity-0",
        )}
      >
        <div className="flex justify-end">
          <AppButton
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1.5"
            disabled={!canEdit}
            onClick={handleRestoreRecommended}
          >
            <RotateCcw className="size-3.5" aria-hidden />
            {t("recommendedAction")}
          </AppButton>
        </div>

        <SectionShell title={t("themeHeading")}>
          <SettingRow label={t("themeSelectLabel")}>
            <div className="flex w-full max-w-xs items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-900">
              {(["light", "dark"] as const).map((mode) => {
                const active = (mounted ? theme : "light") === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => setTheme(mode)}
                    className={cn(
                      "flex flex-1 items-center justify-center gap-2 rounded-md py-1.5 text-sm font-medium transition-all",
                      active
                        ? "bg-white text-slate-900 shadow-sm dark:bg-slate-800 dark:text-white"
                        : "text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200",
                      !canEdit && "pointer-events-none opacity-80",
                    )}
                  >
                    {mode === "light" ? <Sun size={16} /> : <Moon size={16} />}
                    <span>{t(`theme.${mode}`)}</span>
                  </button>
                );
              })}
            </div>
          </SettingRow>

          <SettingRow label={t("languageSelectLabel")}>
            <CheckmarkSelect
              id="appearance-locale"
              listLabel={t("languageSelectLabel")}
              options={languageOptions}
              value={draftLanguage}
              onChange={setDraftLanguage}
              disabled={!canEdit}
              className="w-full max-w-xs"
            />
          </SettingRow>

          <SettingRow label={t("accentPresetsLabel")}>
            <div className="max-w-md space-y-3">
              <div className="flex flex-wrap gap-2" role="listbox" aria-label={t("accentPresetsLabel")}>
                  {ACCENT_ORDER.map((id: DashboardAccentId) => {
                    const hex = ACCENT_HEX[id];
                    const selected = accentKind === "preset" && accent === id;
                    const checkColor = accentOnAccentHex(hex);
                    return (
                      <button
                        key={id}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        disabled={!canEdit}
                        onClick={() => {
                          setAccentPreset(id);
                          setHexDraft(hex);
                        }}
                        className={cn(
                          "relative flex size-7 items-center justify-center rounded-full border transition",
                          selected
                            ? "border-white ring-2 ring-slate-900 dark:ring-white"
                            : "border-slate-200/80 hover:border-slate-400 dark:border-slate-600 dark:hover:border-slate-400",
                          !canEdit && "pointer-events-none",
                        )}
                        style={{ background: hex }}
                        title={t(`accents.${id}`)}
                        aria-label={t(`accents.${id}`)}
                      >
                        {selected ? (
                          <Check className="size-3.5" strokeWidth={2.5} style={{ color: checkColor }} aria-hidden />
                        ) : null}
                      </button>
                    );
                  })}
                </div>

              <div className="flex h-9 max-w-xs items-stretch overflow-hidden rounded-md border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                <button
                  type="button"
                  disabled={!canEdit}
                  className="w-9 shrink-0 border-r border-slate-200 dark:border-slate-700 disabled:opacity-70"
                  style={{ background: normalizeHex(hexDraft) }}
                  onClick={() => colorInputRef.current?.click()}
                  aria-label={t("customColorPicker")}
                />
                <input
                  ref={colorInputRef}
                  type="color"
                  className="sr-only"
                  disabled={!canEdit}
                  value={normalizeHex(hexDraft).slice(0, 7)}
                  onChange={(e) => {
                    setHexDraft(e.target.value);
                    setAccentCustom(e.target.value);
                  }}
                />
                <div className="flex min-w-0 flex-1 items-center px-3">
                  <input
                    type="text"
                    value={hexDraft}
                    disabled={!canEdit}
                    onChange={(e) => setHexDraft(e.target.value)}
                    onBlur={handleApplyCustom}
                    onKeyDown={(e) => e.key === "Enter" && handleApplyCustom()}
                    className="w-full bg-transparent font-mono text-sm text-slate-900 outline-none disabled:opacity-70 dark:text-white"
                    placeholder="#111111"
                    spellCheck={false}
                    aria-label={t("customHexLabel")}
                  />
                </div>
                {canEdit ? (
                  <AppButton
                    variant="secondary"
                    type="button"
                    onClick={handleApplyCustom}
                    className="m-1 h-7 shrink-0 px-2.5 text-xs"
                  >
                    {t("applyCustom")}
                  </AppButton>
                ) : null}
              </div>
            </div>
          </SettingRow>
        </SectionShell>

        <SectionShell title={t("typographyHeading")}>
          <SettingRow label={t("fontFamilyLabel")}>
            <CheckmarkSelect
              id="appearance-font-family"
              listLabel={t("fontFamilyLabel")}
              options={fontOptions}
              value={fontFamily}
              onChange={(v) => setFontFamily(v as DashboardFontFamily)}
              disabled={!canEdit}
              className="w-full max-w-xs"
            />
          </SettingRow>

          <SettingRow label={t("fontSizeLabel")}>
            <CheckmarkSelect
              id="appearance-font-size"
              listLabel={t("fontSizeLabel")}
              options={fontSizeOptions}
              value={String(fontSize)}
              onChange={(v) => setFontSize(Number.parseInt(v, 10))}
              disabled={!canEdit}
              className="w-full max-w-xs"
              searchable
            />
          </SettingRow>
        </SectionShell>

        <SectionShell title={t("layoutHeading")}>
          <SettingRow label={t("sidebarLayoutLabel")}>
            <div className="grid max-w-xl gap-2 sm:grid-cols-3">
              {SIDEBAR_LAYOUT_ORDER.map((layout: DashboardSidebarLayout) => (
                <LayoutCard
                  key={layout}
                  active={sidebarLayout === layout}
                  disabled={!canEdit}
                  onClick={() => setSidebarLayout(layout)}
                  title={t(`layouts.${layout}.title`)}
                  icon={layoutIcons[layout]}
                />
              ))}
            </div>
          </SettingRow>
        </SectionShell>

        <SectionShell title={t("formLayoutHeading")}>
          <SettingRow label={t("labelPlacementLabel")}>
            <div className="flex flex-wrap gap-2">
              {FORM_LABEL_PLACEMENT_ORDER.map((placement: FormLabelPlacement) => (
                <ChoiceChip
                  key={placement}
                  active={formLabelPlacement === placement}
                  disabled={!canEdit}
                  onClick={() => setFormLabelPlacement(placement)}
                >
                  {t(`labelPlacements.${placement}`)}
                </ChoiceChip>
              ))}
            </div>
          </SettingRow>

          <SettingRow label={t("labelAlignLabel")}>
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap gap-2">
                {FORM_LABEL_ALIGN_ORDER.map((align: FormLabelAlign) => {
                  const Icon = align === "left" ? AlignLeft : AlignRight;
                  return (
                    <ChoiceChip
                      key={align}
                      active={formLabelAlign === align}
                      disabled={!canEdit || formLabelPlacement === "top"}
                      onClick={() => setFormLabelAlign(align)}
                      className="h-auto min-w-[8.5rem] flex-col items-stretch gap-1.5 py-2.5"
                    >
                      <span className="inline-flex items-center justify-center gap-1.5">
                        <Icon className="size-4" aria-hidden />
                        {t(`labelAligns.${align}`)}
                      </span>
                      <span
                        aria-hidden
                        className={cn(
                          "flex flex-col gap-1 rounded border border-dashed border-current/30 px-2 py-1.5 text-[10px] leading-none font-normal opacity-80",
                          align === "left" ? "items-start" : "items-end",
                        )}
                      >
                        <span>{t("labelAlignSampleShort")}</span>
                        <span>{t("labelAlignSampleLong")}</span>
                      </span>
                    </ChoiceChip>
                  );
                })}
              </div>
              {formLabelPlacement === "top" ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">{t("labelAlignTopHint")}</p>
              ) : null}
            </div>
          </SettingRow>

          <SettingRow label={t("requiredIndicatorLabel")}>
            <div className="flex flex-wrap gap-2">
              {REQUIRED_INDICATOR_ORDER.map((indicator: RequiredFieldIndicator) => (
                <ChoiceChip
                  key={indicator}
                  active={requiredIndicator === indicator}
                  disabled={!canEdit}
                  onClick={() => setRequiredIndicator(indicator)}
                >
                  {t(`requiredIndicators.${indicator}`)}
                </ChoiceChip>
              ))}
            </div>
          </SettingRow>

          <SettingRow label={t("detailRowLineWidthLabel")}>
            <div className="flex flex-wrap gap-2">
              {DETAIL_ROW_LINE_WIDTH_ORDER.map((width: DetailRowLineWidth) => (
                <ChoiceChip
                  key={width}
                  active={detailRowLineWidth === width}
                  disabled={!canEdit}
                  onClick={() => setDetailRowLineWidth(width)}
                  className="min-w-[4.5rem] flex-col gap-1.5 py-2.5"
                >
                  <span
                    className="block h-0 w-10 border-slate-800 dark:border-slate-200"
                    style={{
                      borderBottomWidth: width === "0" ? 0 : `${width}px`,
                      borderBottomStyle: detailRowLineStyle,
                      opacity: width === "0" ? 0.35 : 1,
                    }}
                    aria-hidden
                  />
                  <span className="text-[11px] font-semibold tabular-nums">
                    {width === "0" ? t("detailRowLineWidths.none") : `${width}px`}
                  </span>
                </ChoiceChip>
              ))}
            </div>
          </SettingRow>

          <SettingRow label={t("detailRowLineStyleLabel")}>
            <div className="flex flex-wrap gap-2">
              {DETAIL_ROW_LINE_STYLE_ORDER.map((style: DetailRowLineStyle) => (
                <ChoiceChip
                  key={style}
                  active={detailRowLineStyle === style}
                  disabled={!canEdit}
                  onClick={() => setDetailRowLineStyle(style)}
                  className="min-w-[5.5rem] flex-col gap-1.5 py-2.5"
                >
                  <span
                    className="block w-12 border-slate-800 dark:border-slate-200"
                    style={{
                      borderBottomWidth: Math.max(Number(detailRowLineWidth) || 1, 1),
                      borderBottomStyle: style,
                    }}
                    aria-hidden
                  />
                  <span className="text-[11px] font-semibold">{t(`detailRowLineStyles.${style}`)}</span>
                </ChoiceChip>
              ))}
            </div>
          </SettingRow>
        </SectionShell>
      </div>
    );
  },
);

AppearancePanel.displayName = "AppearancePanel";
