import type { EntityPathSegment } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";

export type GroupNavTrailEntry = {
  id: number;
  name: string;
};

const TRAIL_STORAGE_KEY = "onetrace:catalogue-group-nav-trail";

function readTrailRaw(): GroupNavTrailEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(TRAIL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((row) => {
        if (!row || typeof row !== "object") return null;
        const id = Number((row as { id?: unknown }).id);
        const name =
          typeof (row as { name?: unknown }).name === "string"
            ? (row as { name: string }).name.trim()
            : "";
        if (!Number.isFinite(id) || id <= 0) return null;
        return { id, name: name || `#${id}` };
      })
      .filter((row): row is GroupNavTrailEntry => row != null);
  } catch {
    return [];
  }
}

function writeTrail(entries: GroupNavTrailEntry[]): void {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(TRAIL_STORAGE_KEY, JSON.stringify(entries));
  } catch {
    /* quota / private mode */
  }
}

/** Start a fresh trail when opening a group from the Catalogue list. */
export function startGroupNavTrail(entry: GroupNavTrailEntry): void {
  writeTrail([{ id: entry.id, name: entry.name.trim() || `#${entry.id}` }]);
}

/**
 * Append a group when drilling in from a parent detail page.
 * If the id is already in the trail, truncate back to that step.
 */
export function pushGroupNavTrail(entry: GroupNavTrailEntry): void {
  const nextEntry = { id: entry.id, name: entry.name.trim() || `#${entry.id}` };
  const trail = readTrailRaw();
  const existingIdx = trail.findIndex((row) => row.id === nextEntry.id);
  if (existingIdx >= 0) {
    writeTrail([...trail.slice(0, existingIdx), nextEntry]);
    return;
  }
  writeTrail([...trail, nextEntry]);
}

function resolveParentTrailEntry(
  parent: number | { id: number; name?: string | null } | null | undefined,
): GroupNavTrailEntry | null {
  if (typeof parent === "number" && Number.isFinite(parent) && parent > 0) {
    return { id: parent, name: `#${parent}` };
  }
  if (parent && typeof parent === "object" && typeof parent.id === "number" && parent.id > 0) {
    const name = typeof parent.name === "string" ? parent.name.trim() : "";
    return { id: parent.id, name: name || `#${parent.id}` };
  }
  return null;
}

/**
 * Resolve breadcrumb trail for the group currently on screen.
 * - If this group is already in the visit trail, keep ancestors above it.
 * - Else if its parent is already in the trail, append under that parent
 *   (Catalogue / group1 / subgroup1).
 * - Else if parent is known on the detail payload, seed [parent, current].
 * - Else trail is only this group (top-level / unknown deep link).
 */
export function syncGroupNavTrailForDetail(detail: {
  id: number;
  name: string;
  parent?: number | { id: number; name?: string | null } | null;
}): GroupNavTrailEntry[] {
  const current = { id: detail.id, name: detail.name.trim() || `#${detail.id}` };
  const trail = readTrailRaw();
  const idx = trail.findIndex((row) => row.id === current.id);
  if (idx >= 0) {
    const next = [...trail.slice(0, idx), current];
    writeTrail(next);
    return next;
  }

  const parentEntry = resolveParentTrailEntry(detail.parent);
  if (parentEntry) {
    const parentIdx = trail.findIndex((row) => row.id === parentEntry.id);
    if (parentIdx >= 0) {
      const parent = {
        ...trail[parentIdx]!,
        name:
          parentEntry.name.startsWith("#") && trail[parentIdx]!.name
            ? trail[parentIdx]!.name
            : parentEntry.name,
      };
      const next = [...trail.slice(0, parentIdx), parent, current];
      writeTrail(next);
      return next;
    }
    const next = [parentEntry, current];
    writeTrail(next);
    return next;
  }

  writeTrail([current]);
  return [current];
}

/** Replace a trail entry's display name (e.g. hydrate parent name after fetch). */
export function renameGroupNavTrailEntry(id: number, name: string): GroupNavTrailEntry[] {
  const nextName = name.trim() || `#${id}`;
  const trail = readTrailRaw().map((row) =>
    row.id === id ? { ...row, name: nextName } : row,
  );
  writeTrail(trail);
  return trail;
}

export function buildGroupNavBreadcrumbSegments(
  catalogueLabel: string,
  trail: GroupNavTrailEntry[],
): EntityPathSegment[] {
  if (trail.length === 0) {
    return [{ label: catalogueLabel, href: routes.dashboard.groups }];
  }
  return [
    { label: catalogueLabel, href: routes.dashboard.groups },
    ...trail.slice(0, -1).map((row) => ({
      label: row.name,
      href: `${routes.dashboard.groups}/${row.id}`,
    })),
    { label: trail[trail.length - 1]?.name ?? "" },
  ];
}
