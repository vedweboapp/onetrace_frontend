import { fetchGroup } from "@/features/groups/api/group.api";
import type { Group, GroupParentRef } from "@/features/groups/types/group.types";
import { resolveParentGroupId } from "@/features/groups/utils/group-parent-payload.util";
import type { EntityPathSegment } from "@/shared/components/layout/entity-path-breadcrumb";
import { routes } from "@/shared/config/routes";

function parentRefName(parent: Group["parent"]): string | null {
  if (parent && typeof parent === "object") {
    const name = (parent as GroupParentRef).name?.trim();
    if (name) return name;
  }
  return null;
}

/**
 * Build Catalogue → … → current breadcrumb by walking parent links.
 * Caps depth to avoid cycles / runaway fetches.
 */
export async function buildGroupBreadcrumbSegments(
  detail: Group,
  catalogueLabel: string,
): Promise<EntityPathSegment[]> {
  const ancestors: { id: number; name: string }[] = [];
  let parentId = Number.parseInt(resolveParentGroupId(detail.parent), 10);
  let parentNameHint = parentRefName(detail.parent);
  const seen = new Set<number>([detail.id]);
  let depth = 0;

  while (Number.isFinite(parentId) && parentId > 0 && depth < 12 && !seen.has(parentId)) {
    seen.add(parentId);
    try {
      const parent = await fetchGroup(parentId);
      ancestors.unshift({
        id: parent.id,
        name: parent.name?.trim() || parentNameHint || `#${parent.id}`,
      });
      parentNameHint = parentRefName(parent.parent);
      parentId = Number.parseInt(resolveParentGroupId(parent.parent), 10);
    } catch {
      ancestors.unshift({
        id: parentId,
        name: parentNameHint || `#${parentId}`,
      });
      break;
    }
    depth += 1;
  }

  return [
    { label: catalogueLabel, href: routes.dashboard.groups },
    ...ancestors.map((row) => ({
      label: row.name,
      href: `${routes.dashboard.groups}/${row.id}`,
    })),
    { label: detail.name },
  ];
}
