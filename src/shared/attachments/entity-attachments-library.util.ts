import type { EntityAttachment } from "@/shared/attachments/entity-attachment.types";

export type EntityAttachmentActor = {
  id?: number;
  email?: string | null;
  username?: string | null;
};

/** Folder row from entity attachments library API. */
export type EntityFolderRef = {
  id: number;
  name: string;
  is_default?: boolean;
  created_at?: string | null;
  modified_at?: string | null;
  created_by?: EntityAttachmentActor | null;
  modified_by?: EntityAttachmentActor | null;
  /** Files nested under this folder in the API payload. */
  attachments?: EntityAttachment[];
  /** Convenience count from nested attachments when present. */
  file_count?: number;
};

/** Parsed `GET …/attachments/` payload. */
export type EntityAttachmentsLibrary = {
  folders: EntityFolderRef[];
  /** All files (folder files + root), flattened for grouping helpers. */
  files: EntityAttachment[];
  /** Files with no folder (`root_files` from API). */
  rootFiles: EntityAttachment[];
  totalFolders?: number;
  totalRootFiles?: number;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function readActor(value: unknown): EntityAttachmentActor | null {
  const row = asRecord(value);
  if (!row) return null;
  return {
    id: typeof row.id === "number" ? row.id : undefined,
    email: typeof row.email === "string" ? row.email : null,
    username: typeof row.username === "string" ? row.username : null,
  };
}

function isFolderLike(value: unknown): boolean {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "number" && typeof row.name === "string";
}

function isFileLike(value: unknown): value is EntityAttachment {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.file === "string" ||
    typeof row.file_name === "string" ||
    typeof row.file_url === "string" ||
    typeof row.attachment === "string" ||
    typeof row.url === "string" ||
    typeof row.content_type_value === "string" ||
    typeof row.file_size === "number"
  );
}

function readFileArray(value: unknown): EntityAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isFileLike).map((file) => {
    const row = file as EntityAttachment & {
      created_by?: EntityAttachmentActor | null;
      modified_by?: EntityAttachmentActor | null;
    };
    return {
      ...row,
      created_by: row.created_by ?? readActor((file as { created_by?: unknown }).created_by),
      modified_by: row.modified_by ?? readActor((file as { modified_by?: unknown }).modified_by),
    } as EntityAttachment;
  });
}

function readFolderArray(value: unknown): EntityFolderRef[] {
  if (!Array.isArray(value)) return [];
  const out: EntityFolderRef[] = [];
  for (const raw of value) {
    if (!isFolderLike(raw)) continue;
    const row = raw as Record<string, unknown>;
    const nested = [
      ...readFileArray(row.attachments),
      ...readFileArray(row.files),
    ].map((file) => ({
      ...file,
      folder: file.folder ?? (row.id as number),
    }));
    out.push({
      id: row.id as number,
      name: row.name as string,
      is_default: row.is_default === true,
      created_at: typeof row.created_at === "string" ? row.created_at : null,
      modified_at: typeof row.modified_at === "string" ? row.modified_at : null,
      created_by: readActor(row.created_by),
      modified_by: readActor(row.modified_by),
      attachments: nested,
      file_count: nested.length,
    });
  }
  return out;
}

function unwrapPayload(data: unknown): unknown {
  const root = asRecord(data);
  if (!root) return data;
  // Prefer unwrapping when nested object carries folders/root_files.
  if ("data" in root) {
    const inner = root.data;
    const innerObj = asRecord(inner);
    if (
      innerObj &&
      ("folders" in innerObj ||
        "root_files" in innerObj ||
        "files" in innerObj ||
        "attachments" in innerObj)
    ) {
      return inner;
    }
    if (Array.isArray(inner)) return inner;
  }
  return data;
}

function dedupeFiles(files: EntityAttachment[]): EntityAttachment[] {
  const seen = new Set<number>();
  const unique: EntityAttachment[] = [];
  for (const file of files) {
    if (typeof file.id === "number") {
      if (seen.has(file.id)) continue;
      seen.add(file.id);
    }
    unique.push(file);
  }
  return unique;
}

/**
 * Normalize attachments-library API responses.
 * Current shape:
 * `{ folders: [{ ..., attachments: [] }], root_files: [], total_folders, total_root_files }`
 */
export function parseEntityAttachmentsLibrary(data: unknown): EntityAttachmentsLibrary {
  const payload = unwrapPayload(data);

  if (Array.isArray(payload)) {
    if (payload.length > 0 && payload.every((row) => isFolderLike(row) && !isFileLike(row))) {
      const folders = readFolderArray(payload);
      const files = folders.flatMap((f) => f.attachments ?? []);
      return { folders, files, rootFiles: [], totalFolders: folders.length, totalRootFiles: 0 };
    }
    if (payload.every((row) => isFileLike(row))) {
      const files = readFileArray(payload);
      return { folders: [], files, rootFiles: files, totalFolders: 0, totalRootFiles: files.length };
    }
    return { folders: [], files: [], rootFiles: [] };
  }

  const body = asRecord(payload);
  if (!body) return { folders: [], files: [], rootFiles: [] };

  const folders = readFolderArray(body.folders);
  const nestedFolderFiles = folders.flatMap((f) => f.attachments ?? []);
  const rootFiles = dedupeFiles([
    ...readFileArray(body.root_files),
    ...readFileArray(body.files),
    ...readFileArray(body.attachments),
  ]).map((file) => ({ ...file, folder: file.folder ?? null }));

  const files = dedupeFiles([...nestedFolderFiles, ...rootFiles]);

  return {
    folders,
    files,
    rootFiles,
    totalFolders:
      typeof body.total_folders === "number" ? body.total_folders : folders.length,
    totalRootFiles:
      typeof body.total_root_files === "number" ? body.total_root_files : rootFiles.length,
  };
}

export function formatAttachmentActor(
  actor?: EntityAttachmentActor | null,
): string {
  if (!actor) return "—";
  const name = actor.username?.trim() || actor.email?.trim();
  return name || "—";
}

export function formatAttachmentDate(value?: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
