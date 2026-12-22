"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";
import { DetailPanelCard } from "@/shared/components/layout/detail-metric-card";
import { DetailSectionCountBadge } from "@/shared/components/layout/detail-section-count-badge";

export type RegisteredRelatedSection = {
  id: string;
  label: string;
  icon?: LucideIcon;
  count?: number | null;
};

type RelatedListSlotsContextValue = {
  upsert: (section: RegisteredRelatedSection) => void;
  remove: (id: string) => void;
  bodySlot: (id: string) => HTMLElement | null;
  actionsSlot: (id: string) => HTMLElement | null;
  footerSlot: HTMLElement | null;
};

export const RelatedListSlotsContext = React.createContext<RelatedListSlotsContextValue | null>(null);

/**
 * A table/list block inside an overview body. Within `EntityRelatedListLayout` it becomes its own
 * related-list card (and nav entry); elsewhere it renders as a regular detail section.
 */
export function DetailRelatedSection({
  id,
  title,
  icon,
  count,
  actions,
  children,
}: {
  id: string;
  title: string;
  icon?: LucideIcon;
  count?: number | null;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const ctx = React.useContext(RelatedListSlotsContext);
  const upsert = ctx?.upsert;
  const remove = ctx?.remove;

  React.useLayoutEffect(() => {
    if (!upsert || !remove) return;
    return () => remove(id);
  }, [id, upsert, remove]);

  React.useLayoutEffect(() => {
    upsert?.({ id, label: title, icon, count });
  }, [id, title, icon, count, upsert]);

  if (!ctx) {
    return (
      <DetailPanelCard
        title={title}
        headerRight={actions}
        badge={typeof count === "number" && count > 0 ? <DetailSectionCountBadge count={count} /> : null}
      >
        {children}
      </DetailPanelCard>
    );
  }

  const body = ctx.bodySlot(id);
  const actionsEl = ctx.actionsSlot(id);
  return (
    <>
      {body ? createPortal(children, body) : null}
      {actions && actionsEl ? createPortal(actions, actionsEl) : null}
    </>
  );
}

/** Header action target of the related-list section the subtree renders in (`undefined` outside one). */
export const RelatedSectionHeaderContext = React.createContext<HTMLElement | null | undefined>(undefined);

/**
 * Section-level actions (Create, Add files, Add note…). Inside a related-list card they move into the
 * card header; elsewhere they render in place.
 */
export function RelatedSectionHeaderActions({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const target = React.useContext(RelatedSectionHeaderContext);
  const node = <div className={className ?? "flex items-center gap-2"}>{children}</div>;
  if (target === undefined) return node;
  return target ? createPortal(node, target) : null;
}

type RelatedSummaryInlineValue = { summary: React.ReactNode; claim: () => () => void };

export const RelatedSummaryInlineContext = React.createContext<RelatedSummaryInlineValue | null>(null);

/**
 * Renders the record business card inside the overview body (e.g. the left column of a map layout)
 * instead of above it, so side columns line up with the card.
 */
export function RelatedSummaryInline() {
  const ctx = React.useContext(RelatedSummaryInlineContext);
  const claim = ctx?.claim;
  React.useLayoutEffect(() => claim?.(), [claim]);
  if (!ctx?.summary) return null;
  return <div className="related-summary">{ctx.summary}</div>;
}

/** Renders `children` in the related-list footer (after every section) when one is available. */
export function RelatedListFooterPortal({ children }: { children: React.ReactNode }) {
  const ctx = React.useContext(RelatedListSlotsContext);
  if (!ctx) return <>{children}</>;
  return ctx.footerSlot ? createPortal(children, ctx.footerSlot) : null;
}
