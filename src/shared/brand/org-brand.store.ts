import { create } from "zustand";

type OrgBrandState = {
  name: string | null;
  logo: string | null;
  setBrand: (brand: { name?: string | null; logo?: string | File | null }) => void;
};

export const useOrgBrandStore = create<OrgBrandState>((set) => ({
  name: null,
  logo: null,
  setBrand: ({ name, logo }) =>
    set((state) => ({
      name: name !== undefined ? (name?.trim() || null) : state.name,
      logo: logo !== undefined ? (typeof logo === "string" ? logo.trim() || null : null) : state.logo,
    })),
}));

const LEGAL_SUFFIXES = new Set([
  "pvt",
  "private",
  "ltd",
  "lmt",
  "limited",
  "llc",
  "llp",
  "inc",
  "corp",
  "corporation",
  "co",
  "company",
]);

/**
 * Keeps short company names as-is (e.g. "Autonom8") and abbreviates long multi-word names
 * (e.g. "Weboapp Discovery Pvt Lmt" -> "WD") so the sidebar brand stays clean.
 */
export function formatCompactBrandName(raw: string | null | undefined): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return "";
  if (trimmed.length <= 14) return trimmed;

  const words = trimmed
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const meaningful = words.filter((w) => !LEGAL_SUFFIXES.has(w.toLowerCase()));
  const source = meaningful.length > 0 ? meaningful : words;

  if (source.length >= 2) {
    return source
      .slice(0, 4)
      .map((w) => w[0]?.toUpperCase() ?? "")
      .join("");
  }

  return `${trimmed.slice(0, 12).trimEnd()}…`;
}
