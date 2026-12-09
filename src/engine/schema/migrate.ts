import { SchemaError } from "./errors";
import { isRecord } from "./guards";
import { PAGE_SCHEMA_VERSION } from "./types";
import { validatePage } from "./validate";
import type { Page } from "./types";

type Migration = (input: Record<string, unknown>) => Record<string, unknown>;

function readVersion(input: Record<string, unknown>): number {
  if (!Object.prototype.hasOwnProperty.call(input, "version") || input.version === undefined) return 0;
  if (typeof input.version !== "number" || !Number.isInteger(input.version)) {
    throw new SchemaError("version", "version must be an integer");
  }
  return input.version;
}

function addDesktopStyles(node: unknown): unknown {
  if (!isRecord(node)) return node;
  const styles = isRecord(node.styles) ? node.styles : {};
  const desktop = isRecord(styles.desktop) ? styles.desktop : {};
  const children = Array.isArray(node.children) ? node.children.map(addDesktopStyles) : node.children;
  return { ...node, styles: { ...styles, desktop }, children };
}

/** v0 documents had no required styles.desktop. */
const from0to1: Migration = (input) => ({
  ...input,
  version: 1,
  root: addDesktopStyles(input.root),
});

const MIGRATIONS: Record<number, Migration> = {
  0: from0to1,
};

export function migratePage(input: unknown): unknown {
  if (!isRecord(input)) throw new SchemaError("invalid", "Page must be an object");
  let version = readVersion(input);
  if (version > PAGE_SCHEMA_VERSION) {
    throw new SchemaError("version", `Page version ${version} is newer than supported version ${PAGE_SCHEMA_VERSION}`);
  }
  let current: Record<string, unknown> = input;
  while (version < PAGE_SCHEMA_VERSION) {
    const migrate = MIGRATIONS[version];
    if (!migrate) throw new SchemaError("version", `Missing migration from version ${version}`);
    current = migrate(current);
    const next = readVersion(current);
    if (next !== version + 1) throw new SchemaError("version", "Migration must increment version by 1");
    version = next;
  }
  return current;
}

/** Migrate an unknown document to the current schema and validate it. */
export function loadPage(input: unknown): Page {
  return validatePage(migratePage(input));
}
