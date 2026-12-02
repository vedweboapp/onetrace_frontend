import type { EntityAttachment } from "@/shared/attachments/entity-attachment.types";

/** Folder row from entity attachments library API. */
export type EntityFolderRef = {
  id: number;
  name: string;
  created_at?: string;
  modified_at?: string;
};

/** Parsed `GET …/attachments/` payload: folders and files as separate lists. */
export type EntityAttachmentsLibrary = {
  folders: EntityFolderRef[];
  files: EntityAttachment[];
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isFolderLike(value: unknown): value is EntityFolderRef {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "number" && typeof row.name === "string";
}

function isFileLike(value: unknown): value is EntityAttachment {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  // Require a file-ish field so plain folder rows ({ id, name }) are not treated as files.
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

function readFolderArray(value: unknown): EntityFolderRef[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isFolderLike).map((row) => ({
    id: row.id,
    name: row.name,
    created_at: typeof row.created_at === "string" ? row.created_at : undefined,
    modified_at: typeof row.modified_at === "string" ? row.modified_at : undefined,
  }));
}

function readFileArray(value: unknown): EntityAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isFileLike) as EntityAttachment[];
}

function unwrapPayload(data: unknown): unknown {
  const root = asRecord(data);
  if (!root) return data;
  if ("data" in root) return root.data;
  return data;
}

/**
 * Normalize attachments-library API responses.
 * Supports:
 * - `{ folders, files }` / `{ folders, attachments }`
 * - `{ data: { folders, files } }`
 * - legacy bare folder arrays / `{ data: Folder[] }`
 * - nested `files`/`attachments` on each folder object
 */
export function parseEntityAttachmentsLibrary(data: unknown): EntityAttachmentsLibrary {
  const payload = unwrapPayload(data);

  if (Array.isArray(payload)) {
    // Legacy: endpoint returned only folders.
    if (payload.every((row) => isFolderLike(row) && !isFileLike(row))) {
      return { folders: readFolderArray(payload), files: [] };
    }
    // Rare legacy: endpoint returned only files.
    if (payload.every((row) => isFileLike(row) && !isFolderLike(row))) {
      return { folders: [], files: readFileArray(payload) };
    }
    return {
      folders: readFolderArray(payload.filter(isFolderLike)),
      files: readFileArray(payload.filter((row) => isFileLike(row) && !isFolderLike(row))),
    };
  }

  const body = asRecord(payload);
  if (!body) return { folders: [], files: [] };

  const folders = readFolderArray(body.folders);
  const files = [
    ...readFileArray(body.files),
    ...readFileArray(body.attachments),
  ];

  // Some payloads nest files under each folder; flatten with folder id.
  for (const raw of Array.isArray(body.folders) ? body.folders : []) {
    const folder = asRecord(raw);
    if (!folder || typeof folder.id !== "number") continue;
    const nested = [
      ...readFileArray(folder.files),
      ...readFileArray(folder.attachments),
    ];
    for (const file of nested) {
      files.push({
        ...file,
        folder: file.folder ?? folder.id,
      });
    }
  }

  // De-dupe files by id when both top-level and nested copies exist.
  const seen = new Set<number>();
  const uniqueFiles: EntityAttachment[] = [];
  for (const file of files) {
    if (typeof file.id === "number") {
      if (seen.has(file.id)) continue;
      seen.add(file.id);
    }
    uniqueFiles.push(file);
  }

  return { folders, files: uniqueFiles };
}
