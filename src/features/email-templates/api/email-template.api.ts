import { useAuthStore } from "@/features/auth/store/auth.store";
import type { EmailTemplate, EmailTemplateInput } from "@/features/email-templates/types/email-template.types";

/**
 * Browser-local persistence for email templates.
 * The backend has no email-template CRUD endpoint yet; swap these functions
 * for API calls once one exists.
 */

const DB_NAME = "onetrace-email-templates";
const STORE = "templates";

type StoredTemplate = EmailTemplate & { scope: string };

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const store = req.result.createObjectStore(STORE, { keyPath: "id", autoIncrement: true });
        store.createIndex("scope", "scope");
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, mode);
    const req = fn(tx.objectStore(STORE));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function currentScope(): string {
  const { user, organizations } = useAuthStore.getState();
  const org = organizations[0];
  const orgId = org?.organization_id ?? org?.id;
  return orgId != null ? `org:${orgId}` : `user:${user?.id ?? "anon"}`;
}

function currentUserName(): string {
  const user = useAuthStore.getState().user;
  if (!user) return "";
  const full = [user.first_name, user.last_name].filter(Boolean).join(" ").trim();
  return full || user.username?.trim() || user.email?.trim() || "";
}

function strip(row: StoredTemplate): EmailTemplate {
  const { scope: _scope, ...rest } = row;
  void _scope;
  return rest;
}

export async function fetchEmailTemplates(): Promise<EmailTemplate[]> {
  const rows = await run<StoredTemplate[]>("readonly", (s) => s.index("scope").getAll(currentScope()));
  return rows.map(strip).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function fetchEmailTemplate(id: number | string): Promise<EmailTemplate | null> {
  const key = Number(id);
  if (!Number.isFinite(key)) return null;
  const row = await run<StoredTemplate | undefined>("readonly", (s) => s.get(key));
  return row && row.scope === currentScope() ? strip(row) : null;
}

export async function createEmailTemplate(input: EmailTemplateInput): Promise<EmailTemplate> {
  const now = new Date().toISOString();
  const who = currentUserName();
  const row = {
    ...input,
    scope: currentScope(),
    createdBy: who,
    modifiedBy: who,
    createdAt: now,
    updatedAt: now,
    usage: 0,
  };
  const id = await run("readwrite", (s) => s.add(row));
  return strip({ ...row, id: Number(id) });
}

export async function updateEmailTemplate(id: number, input: EmailTemplateInput): Promise<EmailTemplate> {
  const existing = await fetchEmailTemplate(id);
  if (!existing) throw new Error("Email template not found");
  const row: StoredTemplate = {
    ...existing,
    ...input,
    scope: currentScope(),
    modifiedBy: currentUserName(),
    updatedAt: new Date().toISOString(),
  };
  await run("readwrite", (s) => s.put(row));
  return strip(row);
}

export async function deleteEmailTemplates(ids: number[]): Promise<void> {
  const db = await openDb();
  const scope = currentScope();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    for (const id of ids) {
      const req = store.get(id);
      req.onsuccess = () => {
        if ((req.result as StoredTemplate | undefined)?.scope === scope) store.delete(id);
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}
