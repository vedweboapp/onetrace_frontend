"use client";
import React, { useState, useCallback, useRef, useEffect, useMemo } from "react";
import { useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Save,
  FileText,
} from "lucide-react";
import type { Template } from "../../types/template.types";
import {
  buildTemplateSavePayload,
  buildTemplateSaveObject,
  formatFieldLabel,
  hydrateTablesFromKeys,
} from "../../api/template-variables.api";
import TemplateDocEditor, { preserveSpacesInHtml } from "./editor";
import {
  readTemplatePageRepeatFlags,
  readDocumentConfiguration,
  stripDocumentConfiguration,
  stripTemplatePageContentWrapper,
  toPageConfigurationPayload,
  serializeTemplateHtml,
} from "./document-configuration";
import type { DocumentConfiguration } from "./document-configuration";
import { AppButton } from "@/shared/ui";

interface TemplatesEditorProps {
  template?: Template | null;
  onSave?: (
    name: string,
    content: string,
    payload: FormData,
    rawObject: ReturnType<typeof buildTemplateSaveObject>
  ) => Promise<void>;
  backUrl?: string;
  moduleName?: string;
  formId?: string | number | null;
}

function formatHtml(raw: string): string {
  const trimmed = raw
    .trim()
    .replace(/src=["']data:image\/([^;]+);base64,[^"']+["']/gi, 'src="image.$1"');
  if (!trimmed) return "";
  const voidTags = new Set([
    "area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "param", "source", "track", "wbr",
  ]);
  const tokens = trimmed.replace(/>\s*</g, ">\n<").split("\n");
  let indent = 0;
  const lines: string[] = [];
  for (const token of tokens) {
    const line = token.trim();
    if (!line) continue;
    const isClosing = /^<\//.test(line);
    const isSelfClosing = /\/>$/.test(line);
    const openMatch = line.match(/^<([a-zA-Z0-9-]+)/);
    const tagName = openMatch ? openMatch[1].toLowerCase() : "";
    const isSingleLinePair =
      openMatch && !isClosing && line.includes(`</${tagName}>`);

    if (isClosing) indent = Math.max(0, indent - 1);
    lines.push(`${"  ".repeat(indent)}${line}`);
    if (
      openMatch &&
      !isClosing &&
      !isSelfClosing &&
      !isSingleLinePair &&
      !voidTags.has(tagName)
    ) {
      indent += 1;
    }
  }
  return lines.join("\n");
}

function hydrateContentWithAttachments(
  content: string,
  attachments: Template["attachments"],
  keys?: Template["keys"] | Template["Keys"],
): string {
  if (!content) return content;

  const withLabelContent = content.replace(
    /\$\{key:"([^"]+)",type:"[^"]*",with_label:true\}/g,
    (variable, key: string, offset: number, source: string) => {
      const precedingContent = source.slice(0, offset);
      if (/<strong\b[^>]*>[\s\S]*?<\/strong><br\s*\/?>\s*$/.test(precedingContent)) {
        return variable;
      }

      const label = formatFieldLabel(key.split(".").pop() || key).replace(
        /[&<>"']/g,
        (character) =>
          ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;",
          })[character]!,
      );
      return `<strong>${label}</strong><br>${variable}`;
    },
  );

  // 1. Dynamic rendering system: Detect items table signature (e.g. <!-- items_table -->)
  // and fetch the configured columns from the keys array to render the table preview
  const hydrated = preserveSpacesInHtml(hydrateTablesFromKeys(withLabelContent, keys));

  if (!attachments?.length) return hydrated;

  // 2. Build a lookup: file_name → full file URL
  const urlByName = new Map<string, string>();
  for (const att of attachments) {
    if (att.file_name && att.file) {
      urlByName.set(att.file_name, att.file);
      // Also map spaces-as-underscores variant as fallback
      urlByName.set(att.file_name.replace(/\s+/g, "_"), att.file);
    }
  }
  if (urlByName.size === 0) return hydrated;

  // Replace src="<bare-filename>" with src="<full-url>" when the filename is known.
  return hydrated.replace(/(<img[^>]*?\ssrc=)(["'])([^"']+)\2/gi, (match, prefix, quote, src) => {
    if (/^https?:\/\/|^data:/i.test(src)) return match;

    const resolved =
      urlByName.get(src) ??
      urlByName.get(decodeURIComponent(src)) ??
      urlByName.get(src.replace(/\s+/g, "_")) ??
      null;

    return resolved ? `${prefix}${quote}${resolved}${quote}` : match;
  });
}

/**
 * Returns the IDs of attachments that were actually present in the initial content
 * but were subsequently removed by the user from the editor content.
 *
 * If the user did not delete anything, returns an empty array.
 */
function findDeletedAttachmentIds(
  currentContent: string,
  originalAttachments: Template["attachments"],
  initiallyPresentIds: Set<number>,
): number[] {
  if (!originalAttachments?.length || !initiallyPresentIds || initiallyPresentIds.size === 0) {
    return [];
  }
  const deletedIds: number[] = [];
  for (const att of originalAttachments) {
    // Only evaluate attachments that were genuinely in the document when loaded!
    if (!initiallyPresentIds.has(att.id)) continue;

    const stillReferenced =
      (att.file && currentContent.includes(att.file)) ||
      (att.file_name && currentContent.includes(att.file_name)) ||
      (att.file_name && currentContent.includes(att.file_name.replace(/\s+/g, "_")));
    if (!stillReferenced) {
      deletedIds.push(att.id);
    }
  }
  return deletedIds;
}

function getDynamicFormId(dynamicForm: Template["dynamic_form"]): string | number | null {
  if (dynamicForm && typeof dynamicForm === "object") return dynamicForm.id;
  return dynamicForm ?? null;
}

export default function TemplatesEditor({
  template,
  onSave,
  backUrl = "/settings/templates",
  moduleName = "quotations",
  formId: propFormId,
}: TemplatesEditorProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isNew = !template;

  const urlFormId =
    searchParams?.get("dynamic_form") ||
    searchParams?.get("form_id") ||
    searchParams?.get("id");
  const urlModule = searchParams?.get("module_name") || searchParams?.get("module");
  const effectiveFormId =
    propFormId ??
    urlFormId ??
    getDynamicFormId(template?.dynamic_form) ??
    template?.form_id ??
    null;

  const resolvedModuleName = (
    urlModule ||
    template?.module ||
    template?.module_name ||
    template?.category ||
    moduleName ||
    "quotations"
  ).trim();
  const rawTemplateContent = template?.content ?? "";
  const [name, setName] = useState(template?.name || template?.template_name || "Untitled Template");
  const [documentConfiguration, setDocumentConfiguration] = useState<DocumentConfiguration>(
    () => readDocumentConfiguration(template?.page_config, template?.content ?? ""),
  );

  // Hydrate content without discarding saved page wrappers or repeat flags.
  const hydratedTemplateHtml = useMemo(
    () =>
      hydrateContentWithAttachments(
        stripDocumentConfiguration(template?.content ?? ""),
        template?.attachments,
        template?.keys || template?.Keys,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [template?.id, template?.content, template?.attachments, template?.keys, template?.Keys],
  );
  const hydratedInitialContent = useMemo(
    () => stripTemplatePageContentWrapper(hydratedTemplateHtml),
    [hydratedTemplateHtml],
  );

  const contentRef = useRef(hydratedTemplateHtml);
  const filesRef = useRef<File[]>([]);
  const dirtyRef = useRef(false);
  const [pageRepeatOverride, setPageRepeatOverride] = useState<{
    base: string;
    flags: boolean[];
  } | null>(null);
  const pageRepeatFlags =
    pageRepeatOverride?.base === rawTemplateContent
      ? pageRepeatOverride.flags
      : readTemplatePageRepeatFlags(rawTemplateContent) ?? [];
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [viewMode, setViewMode] = useState<"compose" | "html">("compose");
  const [composeOverride, setComposeOverride] = useState<{
    base: string;
    content: string;
  } | null>(null);
  const composeContent =
    composeOverride?.base === hydratedInitialContent
      ? composeOverride.content
      : hydratedInitialContent;
  const [htmlDraft, setHtmlDraft] = useState(() =>
    serializeTemplateHtml(hydratedTemplateHtml, documentConfiguration),
  );
  const htmlSnapshotRef = useRef(
    serializeTemplateHtml(hydratedTemplateHtml, documentConfiguration),
  );
  const [editingName, setEditingName] = useState(false);

  // Track which attachments were ACTUALLY present in the initial content when opened
  const initialPresentAttachmentIdsRef = useRef<Set<number>>(new Set());

  useEffect(() => {
    const present = new Set<number>();
    if (template?.attachments?.length) {
      const raw = template.content ?? "";
      for (const att of template.attachments) {
        const isInInitial =
          (att.file && raw.includes(att.file)) ||
          (att.file_name && raw.includes(att.file_name)) ||
          (att.file_name && raw.includes(att.file_name.replace(/\s+/g, "_")));
        if (isInInitial) {
          present.add(att.id);
        }
      }
    }
    initialPresentAttachmentIdsRef.current = present;
  }, [template?.id, template?.content, template?.attachments]);

  useEffect(() => {
    // Re-hydrate when the template is (re-)loaded after a save
    const serialized = serializeTemplateHtml(
      hydratedTemplateHtml,
      documentConfiguration,
    );
    contentRef.current = hydratedTemplateHtml;
    setHtmlDraft(formatHtml(serialized));
    htmlSnapshotRef.current = formatHtml(serialized);

    const tName = template?.name || template?.template_name;
    if (tName) setName(tName);
  }, [hydratedTemplateHtml, template?.name, template?.template_name]);

  const withLabelKeysRef = useRef<Set<string>>(new Set());

  const syncPageRepeatFlags = useCallback(
    (html: string) => {
      const nextFlags = readTemplatePageRepeatFlags(html) ?? [];
      setPageRepeatOverride((current) => {
        const currentFlags =
          current?.base === rawTemplateContent
            ? current.flags
            : readTemplatePageRepeatFlags(rawTemplateContent) ?? [];
        if (
          currentFlags.length === nextFlags.length &&
          currentFlags.every((flag, index) => flag === nextFlags[index])
        ) {
          return current;
        }
        return { base: rawTemplateContent, flags: nextFlags };
      });
    },
    [rawTemplateContent],
  );

  const handleContentChange = useCallback((html: string, newFiles?: File[]) => {
    contentRef.current = html;
    syncPageRepeatFlags(html);
    if (newFiles && newFiles.length > 0) {
      filesRef.current = newFiles;
    }
    if (!dirtyRef.current) {
      dirtyRef.current = true;
      setDirty(true);
    }
  }, [syncPageRepeatFlags]);

  const handleDocumentConfigurationChange = useCallback(
    (configuration: DocumentConfiguration) => {
      setDocumentConfiguration(configuration);
      dirtyRef.current = true;
      setDirty(true);
    },
    [],
  );

  /** Builds the shared save payload (FormData + raw object). */
  const buildPayload = () => {
    const content = serializeTemplateHtml(
      contentRef.current,
      documentConfiguration,
    );
    const formRuleMatch = contentRef.current.match(
      /\bdata-rule-id=["'](\d+)["']/i,
    );
    const formRuleId = formRuleMatch ? Number(formRuleMatch[1]) : null;

    // Detect whether the document has a global header.
    // A header is "global" when either:
    //   • data-is-global-header="true"  (new format set by this editor)
    //   • data-copy-to-whole="true"     (the copyToWhole toggle — old & new docs)
    const isGlobalHeader =
      /data-is-global-header=["']true["']/i.test(contentRef.current) ||
      /<(?:header|div)\b(?=[^>]*\bdata-document-header(?:=["'][^"']*["'])?)(?=[^>]*\bdata-copy-to-whole=["']true["'])[^>]*>/i.test(
        contentRef.current,
      );
    const isGlobalFooter =
      /data-is-global-footer=["']true["']/i.test(contentRef.current) ||
      /<footer\b(?=[^>]*\bdata-document-footer(?:=["'][^"']*["'])?)(?=[^>]*\bdata-copy-to-whole=["']true["'])[^>]*>/i.test(
        contentRef.current,
      );

    const isProjectForms = resolvedModuleName.toLowerCase().trim() === "project_forms";
    const hasTakeoffSnap =
      isProjectForms && /\bhas_takeoff_snap\s*=\s*["']true["']/i.test(contentRef.current);
    const hasAction = /\baction_plane\s*=\s*["']true["']/i.test(contentRef.current);

    const templateData: any = {
      name: name.trim(),
      content,
      page_config: toPageConfigurationPayload(documentConfiguration),
      moduleName: resolvedModuleName,
      files: filesRef.current,
      is_global_header: isGlobalHeader,
      is_global_footer: isGlobalFooter,
      has_action: hasAction,
      withLabelKeys: withLabelKeysRef.current,
      ...(formRuleId !== null ? { form_rule: formRuleId } : {}),
      ...(template?.category ? { category: template.category } : {}),
      ...(template?.description ? { description: template.description } : {}),
      ...(template?.id ? { id: template.id } : {}),
      ...(isProjectForms && effectiveFormId ? { dynamic_form: effectiveFormId } : {}),
      ...(isProjectForms ? { has_takeoff_snap: hasTakeoffSnap } : {}),
    };

    const payload = buildTemplateSavePayload(templateData);
    payload.delete("keys");
    const rawObject = {
      ...buildTemplateSaveObject(templateData),
      content,
    };

    // Only detect removed attachments if they were genuinely in the initial content and removed by the user
    const deletedAttachmentIds = findDeletedAttachmentIds(
      contentRef.current,
      template?.attachments,
      initialPresentAttachmentIdsRef.current,
    );
    if (deletedAttachmentIds.length > 0) {
      payload.append("delete_attachment_ids", JSON.stringify(deletedAttachmentIds));
    }

    return { payload, rawObject, content };
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      const { payload, rawObject, content } = buildPayload();
      await onSave?.(name.trim(), content, payload, rawObject);
      dirtyRef.current = false;
      setDirty(false);
    } catch {
      // error handled by caller toast
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col h-full min-h-0 bg-slate-50 dark:bg-slate-950">
      {/* ── Top bar ── */}
      <div className="flex items-center gap-3 px-4 h-14 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0 shadow-sm">
        <button
          type="button"
          onClick={() => router.push(backUrl)}
          className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors"
        >
          <ArrowLeft size={16} />
          <span className="hidden sm:inline">Templates</span>
        </button>

        <div className="w-px h-5 bg-slate-200 dark:bg-slate-700" />

        {/* Document name – inline editable */}
        {editingName ? (
          <input
            autoFocus
            value={name}
            onChange={(e) => { setName(e.target.value); setDirty(true); }}
            onBlur={() => setEditingName(false)}
            onKeyDown={(e) => e.key === "Enter" && setEditingName(false)}
            className="flex-1 text-sm font-medium bg-transparent border-b-2 border-blue-500 outline-none text-slate-900 dark:text-white max-w-xs"
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditingName(true)}
            className="flex items-center gap-1.5 group"
          >
            <FileText size={15} className="text-blue-500 shrink-0" />
            <span className="text-sm font-medium text-slate-800 dark:text-slate-100 group-hover:underline decoration-dashed underline-offset-2 max-w-[260px] truncate">
              {name}
            </span>
            {dirty && (
              <span className="text-[10px] text-slate-400 dark:text-slate-500 ml-0.5">●</span>
            )}
          </button>
        )}

        <div className="flex-1" />

        {/* Compose / HTML mode switcher */}
        <div className="flex items-center rounded-md border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => {
              if (viewMode === "html") {
                if (htmlDraft !== htmlSnapshotRef.current) {
                  contentRef.current = htmlDraft.replace(/>\s+</g, "><");
                  syncPageRepeatFlags(contentRef.current);
                  setDirty(true);
                }
                setComposeOverride({
                  base: hydratedInitialContent,
                  content: stripTemplatePageContentWrapper(contentRef.current),
                });
                setViewMode("compose");
              }
            }}
            className={`rounded px-2.5 py-1 text-xs font-medium transition ${
              viewMode === "compose"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
            }`}
          >
            Compose
          </button>
          <button
            type="button"
            onClick={() => {
              if (viewMode === "compose") {
                const formatted = formatHtml(
                  serializeTemplateHtml(contentRef.current, documentConfiguration),
                );
                htmlSnapshotRef.current = formatted;
                setHtmlDraft(formatted);
                setViewMode("html");
              }
            }}
            className={`rounded px-2.5 py-1 text-xs font-medium transition ${
              viewMode === "html"
                ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
            }`}
          >
            HTML
          </button>
        </div>

        {/* Save button */}
        <AppButton
          variant="primary"
          size="sm"
          onClick={handleSave}
          loading={saving}
          disabled={!dirty}
          className="gap-1.5"
        >
          <Save className="size-3.5" />
          {isNew ? "Create" : "Save"}
        </AppButton>
      </div>

      {/* ── Editor ── */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {viewMode === "html" ? (
          <textarea
            value={htmlDraft}
            onChange={(e) => setHtmlDraft(e.target.value)}
            className="h-full w-full resize-none bg-slate-950 p-6 font-mono text-xs text-slate-200 outline-none"
            spellCheck={false}
          />
        ) : (
          <TemplateDocEditor
            value={composeContent}
            onChange={handleContentChange}
            autoFocus={isNew}
            moduleName={resolvedModuleName}
            formId={effectiveFormId}
            documentConfiguration={documentConfiguration}
            pageRepeatFlags={pageRepeatFlags}
            onDocumentConfigurationChange={handleDocumentConfigurationChange}
            onSectionWithLabelChange={(keys) => {
              withLabelKeysRef.current = keys;
            }}
          />
        )}
      </div>
    </div>
  );
}