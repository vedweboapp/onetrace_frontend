import api from "@/core/api/axios";
import { triggerBlobDownload } from "@/shared/mass-actions/mass-action.util";
import type { EntityAttachment } from "@/shared/attachments/entity-attachment.types";

export function getEntityAttachmentUrl(attachment: EntityAttachment): string {
  return (
    attachment.file ||
    attachment.file_url ||
    attachment.attachment ||
    attachment.url ||
    ""
  );
}

export function getEntityAttachmentName(attachment: EntityAttachment): string {
  return (
    attachment.file_name ||
    (typeof attachment.file === "string" ? attachment.file.split("/").pop() : null) ||
    "attachment"
  );
}

export async function downloadEntityAttachment(attachment: EntityAttachment): Promise<void> {
  const url = getEntityAttachmentUrl(attachment);
  const filename = getEntityAttachmentName(attachment);
  if (!url) return;

  try {
    const res = await api.get<Blob>(url, { responseType: "blob" });
    if (res.data) {
      triggerBlobDownload(res.data, filename);
      return;
    }
  } catch {
    // continue
  }

  const candidateUrls: string[] = [];
  try {
    const parsed = new URL(url, typeof window !== "undefined" ? window.location.href : undefined);
    if (parsed.pathname.startsWith("/backend/media/") || parsed.pathname.startsWith("/media/")) {
      candidateUrls.push(`${parsed.pathname}${parsed.search}`);
    }
  } catch {
    // ignore
  }
  candidateUrls.push(url);

  for (const candidate of candidateUrls) {
    try {
      const res = await fetch(candidate);
      if (res.ok) {
        triggerBlobDownload(await res.blob(), filename);
        return;
      }
    } catch {
      // try next
    }
  }

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
