"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import {
  Boxes,
  Briefcase,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  FileText,
  FolderKanban,
  History,
  ListTree,
  MapPin,
  Package,
  PackageCheck,
  PanelLeft,
  Paperclip,
  Receipt,
  ShoppingCart,
  StickyNote,
  Truck,
  Undo2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { usePathname, useRouter } from "@/i18n/navigation";
import { cn } from "@/core/utils/http.util";
import { useRelatedListStore } from "@/shared/store/related-list.store";
import { EntityDetailSummaryContext } from "@/shared/components/entity/entity-detail-screen";
import {
  RelatedListSlotsContext,
  RelatedSectionHeaderContext,
  RelatedSummaryInlineContext,
  type RegisteredRelatedSection,
} from "@/shared/components/entity/related-list-slots";
import { CustomizableAppTabs } from "@/shared/ui/customizable-app-tabs";
import type { AppTabItem } from "@/shared/ui/app-tabs";

export type RelatedListNavItem = {
  id: string;
  label: string;
  icon?: LucideIcon;
  count?: number | null;
  /** Initial expanded state before the user toggles it. Defaults to true. */
  defaultOpen?: boolean;
};

export type RelatedListSection = RelatedListNavItem & {
  /** Header-right actions (stopPropagation is handled). */
  actions?: React.ReactNode;
  render: () => React.ReactNode;
};

const ICON_BY_ID: Record<string, LucideIcon> = {
  notes: StickyNote,
  attachments: Paperclip,
  history: History,
  contacts: Users,
  sites: MapPin,
  projects: FolderKanban,
  items: Package,
  lineItems: ClipboardList,
  forms: FileText,
  jobs: Briefcase,
  materials: Boxes,
  dispatch: Truck,
  dispatches: Truck,
  returns: Undo2,
  vendors: Users,
  schedule: CalendarDays,
  scheduling: CalendarDays,
  invoices: Receipt,
  quotations: FileText,
  purchaseOrders: ShoppingCart,
  purchaseReceives: PackageCheck,
};

function sectionIcon(section: RelatedListNavItem): LucideIcon {
  const id = section.id.startsWith("history-") ? section.id.slice("history-".length) : section.id;
  return section.icon ?? ICON_BY_ID[id] ?? ListTree;
}

function orderNotesFirst<T extends { id: string }>(list: T[]): T[] {
  const notes = list.filter((item) => item.id === "notes");
  if (notes.length === 0) return list;
  return [...notes, ...list.filter((item) => item.id !== "notes")];
}

function sectionDomId(scope: string, id: string) {
  return `related-${scope}-${id}`;
}

function RelatedListNav({
  sections,
  activeId,
  onPick,
  compact = false,
}: {
  sections: RelatedListNavItem[];
  activeId: string | null;
  onPick: (id: string) => void;
  compact?: boolean;
}) {
  return (
    <nav className={cn("space-y-0.5", compact ? "p-1.5" : "p-2")}>
      {sections.map((section) => {
        const Icon = sectionIcon(section);
        const active = activeId === section.id;
        return (
          <button
            key={section.id}
            type="button"
            onClick={() => onPick(section.id)}
            className={cn(
              "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors",
              active
                ? "bg-[color:var(--dash-accent)]/10 font-medium text-[color:var(--dash-accent)]"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100",
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            <span className="min-w-0 flex-1 truncate">{section.label}</span>
            {typeof section.count === "number" && section.count > 0 ? (
              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-slate-100 px-1.5 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                {section.count > 99 ? "99+" : section.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </nav>
  );
}

/**
 * Header button: click docks/undocks the related-list panel; hover (while undocked)
 * opens a dropdown of sections. Picking a section jumps to it on the overview tab.
 */
export function RelatedListToggle({
  sections,
  onNavigate,
  className,
}: {
  sections: RelatedListNavItem[];
  /** Switch to the overview tab before scrolling (called on pick / open). */
  onNavigate?: () => void;
  className?: string;
}) {
  const t = useTranslations("Dashboard.common.relatedList");
  const panelOpen = useRelatedListStore((s) => s.panelOpen);
  const togglePanel = useRelatedListStore((s) => s.togglePanel);
  const requestSection = useRelatedListStore((s) => s.requestSection);
  const bodySections = useRelatedListStore((s) => s.bodySections);
  const navSections = React.useMemo<RelatedListNavItem[]>(
    () => orderNotesFirst([...bodySections.filter((b) => !sections.some((s) => s.id === b.id)), ...sections]),
    [bodySections, sections],
  );
  const [hoverOpen, setHoverOpen] = React.useState(false);
  const [pos, setPos] = React.useState({ top: 0, left: 0 });
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const closeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = React.useCallback(() => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  }, []);

  React.useEffect(() => clearCloseTimer, [clearCloseTimer]);

  React.useEffect(() => {
    if (panelOpen) setHoverOpen(false);
  }, [panelOpen]);

  if (navSections.length === 0) return null;

  function openHover() {
    if (panelOpen) return;
    clearCloseTimer();
    const r = buttonRef.current?.getBoundingClientRect();
    if (r) setPos({ top: r.bottom + 6, left: r.left });
    setHoverOpen(true);
  }

  function scheduleClose() {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => setHoverOpen(false), 180);
  }

  function pick(id: string) {
    setHoverOpen(false);
    onNavigate?.();
    requestSection(id);
  }

  return (
    <div
      className={cn("relative shrink-0", panelOpen && "md:hidden", className)}
      onMouseEnter={openHover}
      onMouseLeave={scheduleClose}
    >
      <button
        ref={buttonRef}
        type="button"
        title={t("title")}
        aria-label={t("title")}
        aria-expanded={panelOpen || hoverOpen}
        onClick={() => {
          setHoverOpen(false);
          if (!panelOpen) onNavigate?.();
          togglePanel();
        }}
        className={cn(
          "inline-flex size-8 items-center justify-center rounded-md border transition",
          panelOpen
            ? "border-[color:var(--dash-accent)]/40 bg-[color:var(--dash-accent)]/10 text-[color:var(--dash-accent)]"
            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800",
        )}
      >
        <PanelLeft className="size-4" aria-hidden />
      </button>

      {hoverOpen && !panelOpen && typeof document !== "undefined"
        ? createPortal(
            <div
              className="fixed z-[220] w-60 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg ring-1 ring-black/5 dark:border-slate-700 dark:bg-slate-900"
              style={{ top: pos.top, left: pos.left }}
              onMouseEnter={openHover}
              onMouseLeave={scheduleClose}
            >
              <div className="max-h-80 overflow-y-auto">
                <RelatedListNav sections={navSections} activeId={null} onPick={pick} compact />
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

/** Detail header row: related-list toggle + the remaining (few) tabs. */
export function RelatedListTabsHeader({
  sections,
  tabs,
  value,
  onValueChange,
  overviewTabId,
  storageKey,
  ariaLabel,
  panelIdPrefix,
}: {
  sections: RelatedListNavItem[];
  tabs: readonly AppTabItem[];
  value: string;
  onValueChange: (tab: string) => void;
  overviewTabId: string;
  storageKey: string;
  ariaLabel: string;
  panelIdPrefix: string;
}) {
  return (
    <div className="flex min-w-0 items-center gap-2">
      <RelatedListToggle
        sections={sections}
        onNavigate={() => {
          if (value !== overviewTabId) onValueChange(overviewTabId);
        }}
      />
      <CustomizableAppTabs
        tabs={tabs}
        value={value}
        onValueChange={onValueChange}
        storageKey={storageKey}
        ariaLabel={ariaLabel}
        panelIdPrefix={panelIdPrefix}
        className="min-w-0 flex-1"
      />
    </div>
  );
}

function useInViewOnce<T extends Element>(ref: React.RefObject<T | null>, enabled: boolean) {
  const [seen, setSeen] = React.useState(false);
  React.useEffect(() => {
    if (seen || !enabled) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { rootMargin: "300px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, enabled, seen]);
  return seen;
}

/** Ellipsized cell text gets its full value as a native tooltip. */
function showTruncatedTitle(e: React.MouseEvent<HTMLElement>) {
  const target = e.target as HTMLElement | null;
  const cell = target?.closest("td");
  if (!cell) return;
  for (const el of [target, cell.firstElementChild as HTMLElement | null, cell]) {
    if (!el || el.hasAttribute("title")) continue;
    if (el.scrollWidth > el.clientWidth + 1) {
      const text = el.textContent?.trim();
      if (text) el.setAttribute("title", text);
      return;
    }
  }
}

function RelatedSectionCard({
  scope,
  section,
  open,
  forceMount,
  onToggle,
}: {
  scope: string;
  section: RelatedListSection;
  open: boolean;
  forceMount: boolean;
  onToggle: () => void;
}) {
  const ref = React.useRef<HTMLElement>(null);
  const inView = useInViewOnce(ref, open);
  const mounted = open && (inView || forceMount);
  const icon = sectionIcon(section);
  const [headerActionsEl, setHeaderActionsEl] = React.useState<HTMLElement | null>(null);

  return (
    <section
      ref={ref}
      id={sectionDomId(scope, section.id)}
      data-related-section={section.id}
      className="related-section group/section scroll-mt-4 rounded-lg border border-slate-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-shadow hover:shadow-[0_2px_6px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-slate-950"
    >
      <div
        className={cn(
          "flex min-h-10 items-center gap-2 px-4 py-1.5",
          open
            ? "rounded-t-lg border-b border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50"
            : "rounded-lg",
        )}
      >
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="group/toggle inline-flex min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:rounded focus-visible:ring-2 focus-visible:ring-slate-300"
        >
          <ChevronDown
            className={cn(
              "size-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-hover/toggle:text-slate-700 dark:group-hover/toggle:text-slate-200",
              !open && "-rotate-90",
            )}
            aria-hidden
          />
          {React.createElement(icon, {
            className: "size-3.5 shrink-0 text-slate-400 dark:text-slate-500",
            "aria-hidden": true,
          })}
          <span className="min-w-0 truncate text-[13px] font-semibold text-slate-800 dark:text-slate-100">
            {section.label}
          </span>
          {typeof section.count === "number" && section.count > 0 ? (
            <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[color:var(--dash-accent)]/10 px-1.5 text-[10px] font-semibold tabular-nums text-[color:var(--dash-accent)]">
              {section.count > 99 ? "99+" : section.count}
            </span>
          ) : null}
        </button>
        <div
          className="related-section-actions ml-auto flex shrink-0 items-center gap-2 transition-opacity focus-within:opacity-100 group-hover/section:opacity-100 [@media(hover:hover)]:opacity-0"
          onClick={(e) => e.stopPropagation()}
        >
          {section.actions}
          {open ? <span ref={setHeaderActionsEl} data-header-actions="" className="contents" /> : null}
        </div>
      </div>
      {open ? (
        <RelatedSectionHeaderContext.Provider value={headerActionsEl}>
          <div className="related-section-body px-4 py-3" onMouseOver={showTruncatedTitle}>
            {mounted ? section.render() : <div className="h-12" aria-hidden />}
          </div>
        </RelatedSectionHeaderContext.Provider>
      ) : null}
    </section>
  );
}

type SlotKind = "body" | "actions";
type SlotMap = Record<string, Partial<Record<SlotKind, HTMLElement | null>>>;

function RelatedSlotTarget({
  id,
  kind,
  onSlot,
}: {
  id: string;
  kind: SlotKind;
  onSlot: (id: string, kind: SlotKind, el: HTMLElement | null) => void;
}) {
  const ref = React.useCallback((el: HTMLElement | null) => onSlot(id, kind, el), [id, kind, onSlot]);
  return kind === "actions" ? (
    <span ref={ref} className="contents" />
  ) : (
    <div ref={ref} className="min-w-0" />
  );
}

/**
 * Overview + related-list cards with an optional docked section nav.
 * Pair with `RelatedListToggle` in the detail header.
 */
export function EntityRelatedListLayout({
  scope,
  overview,
  sections,
  className,
}: {
  /** Stable key per entity type (e.g. "client") for persisted open/closed state. */
  scope: string;
  overview: React.ReactNode;
  sections: RelatedListSection[];
  className?: string;
}) {
  const t = useTranslations("Dashboard.common.relatedList");
  const summaryCtx = React.useContext(EntityDetailSummaryContext);
  const panelOpen = useRelatedListStore((s) => s.panelOpen);
  const togglePanel = useRelatedListStore((s) => s.togglePanel);
  const sectionOpen = useRelatedListStore((s) => s.sectionOpen);

  React.useLayoutEffect(() => {
    if (!summaryCtx) return;
    const unclaimSummary = summaryCtx.claimSummary();
    const unclaimHeader = summaryCtx.claimHeaderExtension();
    return () => {
      unclaimSummary();
      unclaimHeader();
    };
  }, [summaryCtx]);
  const [inlineSummaryClaims, setInlineSummaryClaims] = React.useState(0);
  const claimInlineSummary = React.useCallback(() => {
    setInlineSummaryClaims((c) => c + 1);
    return () => setInlineSummaryClaims((c) => Math.max(0, c - 1));
  }, []);
  const inlineSummaryCtx = React.useMemo(
    () => ({ summary: summaryCtx?.summary ?? null, claim: claimInlineSummary }),
    [summaryCtx?.summary, claimInlineSummary],
  );
  const setSectionOpen = useRelatedListStore((s) => s.setSectionOpen);
  const pendingSection = useRelatedListStore((s) => s.pendingSection);
  const clearPendingSection = useRelatedListStore((s) => s.clearPendingSection);
  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [forced, setForced] = React.useState<Set<string>>(() => new Set());
  const rootRef = React.useRef<HTMLDivElement>(null);

  const [registered, setRegistered] = React.useState<RegisteredRelatedSection[]>([]);
  const [slots, setSlots] = React.useState<SlotMap>({});
  const [footerEl, setFooterEl] = React.useState<HTMLElement | null>(null);
  const setSlot = React.useCallback((id: string, kind: SlotKind, el: HTMLElement | null) => {
    setSlots((prev) => {
      if ((prev[id]?.[kind] ?? null) === el) return prev;
      return { ...prev, [id]: { ...prev[id], [kind]: el } };
    });
  }, []);

  const upsert = React.useCallback((section: RegisteredRelatedSection) => {
    setRegistered((prev) => {
      const i = prev.findIndex((x) => x.id === section.id);
      if (i === -1) return [...prev, section];
      const cur = prev[i];
      if (cur.label === section.label && cur.count === section.count && cur.icon === section.icon) return prev;
      const next = prev.slice();
      next[i] = section;
      return next;
    });
  }, []);

  const remove = React.useCallback((id: string) => {
    setRegistered((prev) => (prev.some((x) => x.id === id) ? prev.filter((x) => x.id !== id) : prev));
  }, []);

  const slotsCtx = React.useMemo(
    () => ({
      upsert,
      remove,
      bodySlot: (id: string) => slots[id]?.body ?? null,
      actionsSlot: (id: string) => slots[id]?.actions ?? null,
      footerSlot: footerEl,
    }),
    [upsert, remove, slots, footerEl],
  );

  const registeredSections = React.useMemo<RelatedListSection[]>(
    () =>
      registered.map((r) => ({
        id: r.id,
        label: r.label,
        icon: r.icon,
        count: r.count,
        actions: <RelatedSlotTarget id={r.id} kind="actions" onSlot={setSlot} />,
        render: () => <RelatedSlotTarget id={r.id} kind="body" onSlot={setSlot} />,
      })),
    [registered, setSlot],
  );

  const allSections = React.useMemo(
    () => orderNotesFirst([...registeredSections, ...sections]),
    [registeredSections, sections],
  );
  const registeredIds = React.useMemo(() => new Set(registered.map((r) => r.id)), [registered]);

  const setBodySections = useRelatedListStore((s) => s.setBodySections);
  React.useEffect(() => {
    setBodySections(registered);
  }, [registered, setBodySections]);
  React.useEffect(() => () => setBodySections([]), [setBodySections]);

  const isOpen = React.useCallback(
    (s: RelatedListSection) => sectionOpen[`${scope}:${s.id}`] ?? s.defaultOpen ?? true,
    [sectionOpen, scope],
  );

  const goTo = React.useCallback(
    (id: string) => {
      setSectionOpen(`${scope}:${id}`, true);
      setForced((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
      setActiveId(id);
      window.setTimeout(() => {
        document
          .getElementById(sectionDomId(scope, id))
          ?.scrollIntoView({ behavior: "smooth", block: "start" });
      }, 60);
    },
    [scope, setSectionOpen],
  );

  React.useEffect(() => {
    if (!pendingSection) return;
    if (!allSections.some((s) => s.id === pendingSection)) return;
    goTo(pendingSection);
    clearPendingSection();
  }, [pendingSection, allSections, goTo, clearPendingSection]);

  React.useEffect(() => () => clearPendingSection(), [clearPendingSection]);

  React.useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    const els = Array.from(root.querySelectorAll<HTMLElement>("[data-related-section]"));
    if (els.length === 0) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const first = visible[0]?.target.getAttribute("data-related-section");
        if (first) setActiveId(first);
      },
      { rootMargin: "-15% 0px -65% 0px" },
    );
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [allSections]);

  const showPanel = panelOpen && allSections.length > 0;

  return (
    <RelatedListSlotsContext.Provider value={slotsCtx}>
    <div
      ref={rootRef}
      className={cn(
        "flex min-w-0 items-start gap-4",
        showPanel ? "md:-ml-4 lg:-ml-5" : "pt-3",
        className,
      )}
    >
      {showPanel ? (
        <aside
          aria-label={t("title")}
          className="sticky top-0 hidden min-h-[calc(100dvh-7.5rem)] max-h-[calc(100dvh-7.5rem)] w-52 shrink-0 flex-col overflow-hidden border-r border-slate-200 bg-white md:flex dark:border-slate-800 dark:bg-slate-950"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              {t("title")}
            </p>
            <button
              type="button"
              title={t("title")}
              aria-label={t("title")}
              aria-expanded={true}
              onClick={togglePanel}
              className="inline-flex size-7 items-center justify-center rounded-md text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <PanelLeft className="size-4" aria-hidden />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            <RelatedListNav sections={allSections} activeId={activeId} onPick={goTo} />
          </div>
        </aside>
      ) : null}
      <div className={cn("related-cards min-w-0 flex-1 space-y-3", showPanel && "pt-3")}>
        {summaryCtx?.headerExtension ? (
          <div className="related-tabs-bar flex min-w-0 items-center border-b border-slate-200/80 pb-2 dark:border-slate-800">
            {summaryCtx.headerExtension}
          </div>
        ) : null}
        {summaryCtx?.summary && inlineSummaryClaims === 0 ? (
          <div className="related-summary">{summaryCtx.summary}</div>
        ) : null}
        <RelatedSummaryInlineContext.Provider value={inlineSummaryCtx}>
          <div className="related-overview min-w-0">{overview}</div>
        </RelatedSummaryInlineContext.Provider>
        {allSections.map((section) => {
          const open = isOpen(section);
          return (
            <RelatedSectionCard
              key={section.id}
              scope={scope}
              section={section}
              open={open}
              forceMount={registeredIds.has(section.id) || forced.has(section.id)}
              onToggle={() => setSectionOpen(`${scope}:${section.id}`, !open)}
            />
          );
        })}
        <div ref={setFooterEl} className="empty:hidden" />
      </div>
    </div>
    </RelatedListSlotsContext.Provider>
  );
}

/** `?tab=<sectionId>` deep links land on the overview tab and scroll to that section. */
export function requestRelatedListSection(sectionId: string) {
  useRelatedListStore.getState().requestSection(sectionId);
}

/**
 * Active tab state synced with `?tab=`. Tab ids that are now related-list sections
 * (legacy deep links / quick-create returns) open the overview and scroll to the section.
 */
export function useRelatedListDetailTabs({
  tabIds,
  relatedIds,
  defaultTab,
  syncUrl = true,
}: {
  tabIds: readonly string[];
  relatedIds: readonly string[];
  defaultTab: string;
  /** False when embedded in another screen that owns `?tab=`. */
  syncUrl?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const tabKey = tabIds.join("|");
  const relatedKey = relatedIds.join("|");
  const tabSet = React.useMemo(() => new Set(tabKey.split("|")), [tabKey]);
  const relatedSet = React.useMemo(() => new Set(relatedKey.split("|")), [relatedKey]);

  const tabFromUrl = syncUrl ? searchParams.get("tab") : null;
  const [activeTab, setActiveTab] = React.useState(() =>
    tabFromUrl && tabSet.has(tabFromUrl) ? tabFromUrl : defaultTab,
  );

  React.useEffect(() => {
    if (!syncUrl) return;
    const tab = searchParams.get("tab");
    if (!tab) return;
    if (relatedSet.has(tab)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveTab(defaultTab);
      requestRelatedListSection(tab);
    } else if (tabSet.has(tab)) {
      setActiveTab(tab);
    } else {
      return;
    }
    const p = new URLSearchParams(searchParams.toString());
    p.delete("tab");
    const qs = p.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }, [syncUrl, searchParams, pathname, router, tabSet, relatedSet, defaultTab]);

  const changeTab = React.useCallback(
    (tab: string) => {
      setActiveTab(tab);
      if (!syncUrl) return;
      const p = new URLSearchParams(searchParams.toString());
      if (tab === defaultTab) p.delete("tab");
      else p.set("tab", tab);
      const qs = p.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [syncUrl, searchParams, pathname, router, defaultTab],
  );

  const goToOverview = React.useCallback(() => {
    setActiveTab((cur) => (cur === defaultTab ? cur : defaultTab));
  }, [defaultTab]);

  return { activeTab, setActiveTab, changeTab, goToOverview };
}
