/** Display helpers for entity summary cards. */

export function detailCardText(value: unknown, fallback = "—"): string {
  if (value == null) return fallback;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed || fallback;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return fallback;
}

export function detailCardRefName(
  value: unknown,
  nameKeys: string[] = ["name", "site_name", "title", "label"],
): string {
  if (value == null) return "—";
  if (typeof value === "number" && Number.isFinite(value)) return `#${value}`;
  if (typeof value === "string") return detailCardText(value);
  if (typeof value === "object") {
    const row = value as Record<string, unknown>;
    for (const key of nameKeys) {
      const raw = row[key];
      if (typeof raw === "string" && raw.trim()) return raw.trim();
    }
    if (typeof row.id === "number") return `#${row.id}`;
  }
  return "—";
}
