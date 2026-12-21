"use client";

import type { CSSProperties, ReactNode } from "react";
import * as React from "react";
import { useSyncExternalStore } from "react";
import { useTheme } from "@teispace/next-themes";
import { useLocale } from "next-intl";
import { usePathname } from "next/navigation";
import { useShallow } from "zustand/react/shallow";
import type { DashboardAccentId } from "@/features/settings/personal-profile/store/dashboard-appearance.store";
import {
  setDashboardAppearanceUserKey,
  useDashboardAppearanceStore,
} from "@/features/settings/personal-profile/store/dashboard-appearance.store";
import { useAuthStore } from "@/features/auth/store/auth.store";
import { fetchPersonalProfile } from "@/features/settings/personal-profile/api/personal-profile.api";
import { hydrateAppearanceFromProfile } from "@/features/settings/personal-profile/utils/hydrate-appearance-from-profile";
import { resolveAppearancePreferencesFromSettings } from "@/features/settings/personal-profile/utils/appearance-preferences.util";
import type { PersonalProfileResponse } from "@/features/settings/personal-profile/types/types";
import { useTabLayoutsStore } from "@/shared/store/tab-layouts.store";
import {
  ACCENT_HEX,
  accentOnAccentHex,
  normalizeAccentHex,
} from "@/features/dashboard/utils/accent-hex.util";
import {
  FONT_FAMILY_CSS,
  GOOGLE_FONTS_STYLESHEET,
  applyDashTextScaleVars,
  buildDashTextScale,
} from "@/features/dashboard/utils/appearance-typography.util";
import { stripLocaleSegmentsFromPathname } from "@/i18n/locale-path";
import { routing } from "@/i18n/routing";
import { cn } from "@/core/utils/http.util";

type Props = {
  children: ReactNode;
  className?: string;
};

function isMonochromeBlackPreset(
  accentKind: "preset" | "custom",
  accentId: DashboardAccentId,
  customHex: string,
): boolean {
  if (accentKind === "preset" && accentId === "black") return true;
  if (accentKind === "custom" && normalizeAccentHex(customHex).toLowerCase() === "#111111") return true;
  return false;
}

function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/**
 * Applies dashboard appearance tokens (accent, typography, form layout, chrome layout)
 * via CSS variables + data attributes for the whole dashboard shell.
 * Also mirrors tokens onto `document.documentElement` so portaled menus/modals match.
 */
export function DashboardAppearanceScope({ children, className }: Props) {
  const { resolvedTheme, setTheme } = useTheme();
  const locale = useLocale();
  const pathname = usePathname();
  const localeRef = React.useRef(locale);
  const pathnameRef = React.useRef(pathname);
  localeRef.current = locale;
  pathnameRef.current = pathname;
  const mounted = useIsClient();
  const userId = useAuthStore((s) => s.user?.id);

  React.useEffect(() => {
    setDashboardAppearanceUserKey(userId);
  }, [userId]);

  React.useEffect(() => {
    if (!userId) {
      useTabLayoutsStore.getState().clearLayouts();
      return;
    }
    // Drop previous user's in-memory layouts before profile hydrate.
    useTabLayoutsStore.getState().clearLayouts();
    let cancelled = false;
    void (async () => {
      try {
        const data = await fetchPersonalProfile(String(userId));
        if (cancelled) return;
        const resolved =
          data && typeof data === "object" && "data" in data
            ? (data as { data: PersonalProfileResponse }).data
            : (data as PersonalProfileResponse);
        const preferences = resolveAppearancePreferencesFromSettings(
          resolved?.appearance_settings,
        );
        const hydrated = hydrateAppearanceFromProfile(preferences);
        if (hydrated.themeMode) {
          setTheme(hydrated.themeMode);
        }
        const nextLang = hydrated.language?.trim();
        const currentLocale = localeRef.current;
        if (
          nextLang &&
          nextLang !== currentLocale &&
          (routing.locales as readonly string[]).includes(nextLang)
        ) {
          const bare = stripLocaleSegmentsFromPathname(pathnameRef.current || "/");
          const path = bare === "/" ? "" : bare;
          const suffix =
            typeof window !== "undefined"
              ? `${window.location.search}${window.location.hash}`
              : "";
          window.location.assign(`/${nextLang}${path}${suffix}`);
        }
      } catch {
        /* local tab layouts / appearance remain as appearance defaults */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, setTheme]);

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
    })),
  );

  let hex =
    accentKind === "custom" ? normalizeAccentHex(customAccentHex) : ACCENT_HEX[accent];

  const dark = mounted && resolvedTheme === "dark";
  if (dark && isMonochromeBlackPreset(accentKind, accent, customAccentHex)) {
    hex = "#ffffff";
  }

  const onHex = accentOnAccentHex(hex);
  const typeScale = buildDashTextScale(fontSize);

  const style = {
    "--dash-accent": hex,
    "--dash-on-accent": onHex,
    "--dash-font-family": FONT_FAMILY_CSS[fontFamily],
    "--dash-font-size": typeScale.root,
    "--dash-label-size": typeScale.label,
    "--dash-body-size": typeScale.body,
    "--dash-type-scale": typeScale.scale,
    "--dash-text-2xs": typeScale.text2xs,
    "--dash-text-xs": typeScale.textXs,
    "--dash-text-sm": typeScale.textSm,
    "--dash-text-base": typeScale.textBase,
    "--dash-text-lg": typeScale.textLg,
    "--dash-text-xl": typeScale.textXl,
    "--dash-text-2xl": typeScale.text2xl,
    "--dash-detail-row-line-width": `${detailRowLineWidth}px`,
    "--dash-detail-row-line-style": detailRowLineStyle,
    fontFamily: "var(--dash-font-family)",
    fontSize: "var(--dash-body-size)",
  } as CSSProperties;

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const id = "dash-appearance-google-fonts";
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = GOOGLE_FONTS_STYLESHEET;
    document.head.appendChild(link);
  }, []);

  // Keep document from scrolling under the h-dvh shell (double scrollbar + bottom gap
  // when the sidebar width changes and content briefly overflows the viewport).
  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const html = document.documentElement;
    const { body } = document;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
    };
  }, []);

  React.useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.style.setProperty("--dash-accent", hex);
    root.style.setProperty("--dash-on-accent", onHex);
    root.style.setProperty("--dash-font-family", FONT_FAMILY_CSS[fontFamily]);
    applyDashTextScaleVars(root.style, fontSize);
    root.style.setProperty("--dash-detail-row-line-width", `${detailRowLineWidth}px`);
    root.style.setProperty("--dash-detail-row-line-style", detailRowLineStyle);
    root.style.fontFamily = "var(--dash-font-family)";
    root.style.fontSize = typeScale.root;
    root.setAttribute("data-font-size", String(fontSize));
    root.setAttribute("data-font-family", fontFamily);
    root.setAttribute("data-form-label", formLabelPlacement);
    root.setAttribute("data-form-label-align", formLabelAlign);
    root.setAttribute("data-required-indicator", requiredIndicator);
    root.setAttribute("data-detail-row-line-width", detailRowLineWidth);
    root.setAttribute("data-detail-row-line-style", detailRowLineStyle);
  }, [
    hex,
    onHex,
    fontFamily,
    fontSize,
    formLabelPlacement,
    formLabelAlign,
    requiredIndicator,
    detailRowLineWidth,
    detailRowLineStyle,
    typeScale.root,
    typeScale.label,
    typeScale.body,
    typeScale.scale,
    typeScale.textXs,
    typeScale.textSm,
    typeScale.textBase,
  ]);

  return (
    <div
      className={cn("dash-appearance-scope", className)}
      style={style}
      data-sidebar-layout={sidebarLayout}
      data-form-label={formLabelPlacement}
      data-form-label-align={formLabelAlign}
      data-required-indicator={requiredIndicator}
      data-detail-row-line-width={detailRowLineWidth}
      data-detail-row-line-style={detailRowLineStyle}
      data-font-family={fontFamily}
      data-font-size={String(fontSize)}
    >
      {children}
    </div>
  );
}
