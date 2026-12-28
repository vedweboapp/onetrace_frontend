"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import { TextStyleKit } from "@tiptap/extension-text-style";
import { TableKit } from "@tiptap/extension-table";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, CodeXml, Highlighter, ImagePlus,
  Italic, Link as LinkIcon, List, ListIndentDecrease, ListIndentIncrease, ListOrdered, Minus,
  MousePointerClick, Paperclip, Pencil, Redo2, RemoveFormatting, Strikethrough, Table, Trash2,
  Underline, Undo2, Unlink, type LucideIcon,
} from "lucide-react";
import { cn } from "@/core/utils/http.util";
import { toastError } from "@/shared/feedback/app-toast";
import { AppButton, AppModal, FieldErrorText, FieldLabel, surfaceInputClassName } from "@/shared/ui";
import {
  EmailButton, EmailImage, EmailIndent, MAX_INDENT, normalizeAlign, type EmailAlign,
} from "@/features/email-templates/components/email-editor-extensions";
import { emailContentCss, isSafeEmailUrl, sanitizeEmailHtml } from "@/features/email-templates/utils/email-html.util";

const FONTS = [
  { label: "Sans Serif", value: "Arial, Helvetica, sans-serif" },
  { label: "Serif", value: "Georgia, 'Times New Roman', serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Tahoma", value: "Tahoma, Geneva, sans-serif" },
  { label: "Trebuchet", value: "'Trebuchet MS', sans-serif" },
  { label: "Monospace", value: "'Courier New', monospace" },
];
const SIZES = ["12px", "13px", "14px", "16px", "18px", "20px", "24px", "28px", "32px"];
const TEXT_COLORS = ["#0f172a", "#475569", "#94a3b8", "#dc2626", "#ea580c", "#ca8a04", "#16a34a", "#0d9488", "#2563eb", "#7c3aed", "#db2777", "#ffffff"];
const HIGHLIGHTS = ["#fef08a", "#fed7aa", "#fecaca", "#bbf7d0", "#a5f3fc", "#bfdbfe", "#ddd6fe", "#fbcfe8", "#e2e8f0"];
const MAX_IMAGE = 2 * 1024 * 1024;

const EDITOR_CSS = `${emailContentCss(".email-editor .ProseMirror")}
.email-editor .ProseMirror { min-height: 320px; padding: 16px 18px; outline: none; }
.email-editor .ProseMirror p.is-editor-empty:first-child::before { content: attr(data-placeholder); float: left; height: 0; color: #94a3b8; pointer-events: none; }
.email-editor .ProseMirror img.ProseMirror-selectednode,
.email-editor .ProseMirror [data-email-button].ProseMirror-selectednode { outline: 2px solid var(--dash-accent, #0d9488); outline-offset: 2px; }
.email-editor .ProseMirror .selectedCell { background: #eff6ff; }
.email-editor .ProseMirror .tableWrapper { overflow-x: auto; }
`;

export type EmailBodyEditorHandle = { insertText: (text: string) => void };

type Props = {
  initialValue: string;
  onChange: (html: string) => void;
  onAttach: () => void;
  invalid?: boolean;
  ref?: React.Ref<EmailBodyEditorHandle>;
};

function ToolButton({ icon: Icon, label, active, disabled, onClick }: {
  icon: LucideIcon; label: string; active?: boolean; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded text-slate-600 transition hover:bg-slate-200/70 hover:text-slate-900 disabled:pointer-events-none disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-700",
        active && "bg-white text-[color:var(--dash-accent)] shadow-sm dark:bg-slate-950",
      )}
    >
      <Icon className="size-4" aria-hidden />
    </button>
  );
}

const Divider = () => <span className="mx-1 h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700" aria-hidden />;

const selectClass =
  "h-7 rounded border border-slate-200 bg-white px-1.5 text-xs text-slate-700 outline-none focus:border-[color:var(--dash-accent)] disabled:opacity-40 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200";

function ColorTool({ icon: Icon, label, colors, value, disabled, onPick, onReset, resetLabel }: {
  icon: LucideIcon; label: string; colors: string[]; value?: string; disabled?: boolean;
  onPick: (c: string) => void; onReset: () => void; resetLabel: string;
}) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        title={label}
        aria-label={label}
        aria-expanded={open}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((v) => !v)}
        className="relative inline-flex size-7 items-center justify-center rounded text-slate-600 hover:bg-slate-200/70 disabled:opacity-35 dark:text-slate-300 dark:hover:bg-slate-700"
      >
        <Icon className="size-4" aria-hidden />
        <span className="absolute inset-x-1.5 bottom-0.5 h-0.5 rounded" style={{ background: value || "#cbd5e1" }} />
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-30 mt-1 w-44 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="grid grid-cols-6 gap-1.5">
            {colors.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onPick(c); setOpen(false); }}
                className="size-5 rounded border border-slate-200 dark:border-slate-600"
                style={{ background: c }}
              />
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <input
              type="color"
              aria-label={label}
              value={value && /^#[0-9a-f]{6}$/i.test(value) ? value : colors[0]}
              onChange={(e) => onPick(e.target.value)}
              className="h-6 w-10 cursor-pointer rounded border border-slate-200"
            />
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onReset(); setOpen(false); }} className="text-xs text-slate-500 hover:underline">
              {resetLabel}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function changeIndent(editor: Editor, delta: 1 | -1) {
  if (editor.isActive("listItem")) {
    if (delta > 0) editor.chain().focus().sinkListItem("listItem").run();
    else editor.chain().focus().liftListItem("listItem").run();
    return;
  }
  editor.chain().focus().command(({ tr, state }) => {
    const { from, to } = state.selection;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === "paragraph" || node.type.name === "heading") {
        const next = Math.min(MAX_INDENT, Math.max(0, (Number(node.attrs.indent) || 0) + delta));
        tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
      }
    });
    return true;
  }).run();
}

type Dialog = { kind: "link"; url: string } | { kind: "button"; url: string; label: string; bg: string; editing: boolean };

export function EmailBodyEditor({ initialValue, onChange, onAttach, invalid, ref }: Props) {
  const t = useTranslations("Dashboard.emailTemplates");
  const [source, setSource] = React.useState<string | null>(null);
  const [dialog, setDialog] = React.useState<Dialog | null>(null);
  const [dialogError, setDialogError] = React.useState("");
  const [uploading, setUploading] = React.useState(false);
  const imageInput = React.useRef<HTMLInputElement>(null);
  const sourceRef = React.useRef<HTMLTextAreaElement>(null);
  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ link: { openOnClick: false, autolink: true } }),
      TextStyleKit,
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ["heading", "paragraph"] }),
      Placeholder.configure({ placeholder: t("bodyPlaceholder") }),
      TableKit.configure({ table: { resizable: true } }),
      EmailImage.configure({ allowBase64: true }),
      EmailButton,
      EmailIndent,
    ],
    content: initialValue,
    editorProps: { attributes: { "aria-label": t("emailBody"), role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => onChangeRef.current(e.getHTML()),
  });

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      if (!e) return null;
      const ts = e.getAttributes("textStyle");
      return {
        bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"),
        font: (ts.fontFamily as string | undefined) ?? "", size: (ts.fontSize as string | undefined) ?? "",
        color: ts.color as string | undefined, highlight: e.getAttributes("highlight").color as string | undefined,
        align: (["left", "center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
        bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"), link: e.isActive("link"),
        image: e.isActive("image") ? (e.getAttributes("image") as { width?: number; align?: string }) : null,
        button: e.isActive("emailButton") ? (e.getAttributes("emailButton") as { href: string; label: string; bg: string; align: string }) : null,
        table: e.isActive("table"),
        canUndo: e.can().undo(), canRedo: e.can().redo(),
      };
    },
  });

  const updateSource = (next: string) => {
    setSource(next);
    onChangeRef.current(sanitizeEmailHtml(next));
  };

  React.useImperativeHandle(ref, () => ({
    insertText: (text) => {
      if (source !== null) {
        const el = sourceRef.current;
        const start = el?.selectionStart ?? source.length;
        const end = el?.selectionEnd ?? source.length;
        updateSource(source.slice(0, start) + text + source.slice(end));
        requestAnimationFrame(() => {
          el?.focus();
          el?.setSelectionRange(start + text.length, start + text.length);
        });
        return;
      }
      editor?.chain().focus().insertContent({ type: "text", text }).run();
    },
  }));

  const toggleSource = () => {
    if (!editor) return;
    if (source === null) {
      setSource(editor.getHTML().replace(/></g, ">\n<"));
    } else {
      editor.commands.setContent(sanitizeEmailHtml(source), { emitUpdate: true });
      setSource(null);
    }
  };

  const off = !editor || source !== null;
  const run = (fn: (c: ReturnType<Editor["chain"]>) => ReturnType<Editor["chain"]>) => () => {
    if (editor) fn(editor.chain().focus()).run();
  };

  const openDialog = (d: Dialog) => {
    setDialogError("");
    setDialog(d);
  };

  const applyDialog = () => {
    if (!editor || !dialog) return;
    let url = dialog.url.trim();
    if (url && !/^[a-z]+:/i.test(url) && !url.startsWith("{{")) url = `https://${url}`;
    if (!isSafeEmailUrl(url)) {
      setDialogError(t("toolbar.invalidUrl"));
      return;
    }
    if (dialog.kind === "link") {
      if (editor.state.selection.empty && !editor.isActive("link")) {
        editor.chain().focus().insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
      } else {
        editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
      }
    } else {
      const attrs = { href: url, label: dialog.label.trim() || t("toolbar.button"), bg: dialog.bg };
      if (dialog.editing) editor.chain().focus().updateAttributes("emailButton", attrs).run();
      else editor.chain().focus().insertContent({ type: "emailButton", attrs }).run();
    }
    setDialog(null);
  };

  const onImage = async (file: File | undefined) => {
    if (!file || !editor) return;
    if (file.size > MAX_IMAGE) {
      toastError(t("toolbar.imageTooLarge"));
      return;
    }
    setUploading(true);
    try {
      const src = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ""));
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      if (!isSafeEmailUrl(src, true)) {
        toastError(t("imageUploadError"));
        return;
      }
      if (!editor.isDestroyed) editor.chain().focus().setImage({ src, alt: file.name, width: 320 }).run();
    } catch {
      toastError(t("imageUploadError"));
    } finally {
      setUploading(false);
    }
  };

  const alignIcons: Array<[EmailAlign, LucideIcon, string]> = [
    ["left", AlignLeft, t("toolbar.alignLeft")],
    ["center", AlignCenter, t("toolbar.alignCenter")],
    ["right", AlignRight, t("toolbar.alignRight")],
  ];
  const selectedNode = s?.image ? "image" : s?.button ? "emailButton" : null;
  const selectedAlign = normalizeAlign(s?.image?.align ?? s?.button?.align);

  return (
    <div className={cn("email-editor rounded-lg border bg-white dark:bg-slate-950", invalid ? "border-red-500" : "border-slate-200 dark:border-slate-700")}>
      <style>{EDITOR_CSS}</style>
      <div role="toolbar" aria-label={t("emailBody")} className="sticky top-0 z-20 flex flex-wrap items-center gap-0.5 rounded-t-lg border-b border-slate-200 bg-slate-50 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900">
        <ToolButton icon={Bold} label={t("toolbar.bold")} active={s?.bold} disabled={off} onClick={run((c) => c.toggleBold())} />
        <ToolButton icon={Italic} label={t("toolbar.italic")} active={s?.italic} disabled={off} onClick={run((c) => c.toggleItalic())} />
        <ToolButton icon={Underline} label={t("toolbar.underline")} active={s?.underline} disabled={off} onClick={run((c) => c.toggleUnderline())} />
        <ToolButton icon={Strikethrough} label={t("toolbar.strike")} active={s?.strike} disabled={off} onClick={run((c) => c.toggleStrike())} />
        <Divider />
        <select aria-label={t("toolbar.font")} disabled={off} className={selectClass} value={s?.font ?? ""} onChange={(e) => run((c) => (e.target.value ? c.setFontFamily(e.target.value) : c.unsetFontFamily()))()}>
          <option value="">{FONTS[0].label}</option>
          {FONTS.slice(1).map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
        </select>
        <select aria-label={t("toolbar.size")} disabled={off} className={cn(selectClass, "ml-1")} value={s?.size ?? ""} onChange={(e) => run((c) => (e.target.value ? c.setFontSize(e.target.value) : c.unsetFontSize()))()}>
          <option value="">{t("toolbar.size")}</option>
          {SIZES.map((z) => <option key={z} value={z}>{z}</option>)}
        </select>
        <Divider />
        <ColorTool icon={Baseline} label={t("toolbar.textColor")} colors={TEXT_COLORS} value={s?.color} disabled={off} resetLabel={t("toolbar.reset")} onPick={(c) => editor?.chain().focus().setColor(c).run()} onReset={run((c) => c.unsetColor())} />
        <ColorTool icon={Highlighter} label={t("toolbar.highlight")} colors={HIGHLIGHTS} value={s?.highlight} disabled={off} resetLabel={t("toolbar.reset")} onPick={(c) => editor?.chain().focus().setHighlight({ color: c }).run()} onReset={run((c) => c.unsetHighlight())} />
        <Divider />
        {alignIcons.map(([a, icon, label]) => (
          <ToolButton key={a} icon={icon} label={label} active={s?.align === a} disabled={off} onClick={run((c) => c.setTextAlign(a))} />
        ))}
        <ToolButton icon={AlignJustify} label={t("toolbar.alignJustify")} active={s?.align === "justify"} disabled={off} onClick={run((c) => c.setTextAlign("justify"))} />
        <Divider />
        <ToolButton icon={List} label={t("toolbar.bulletList")} active={s?.bullet} disabled={off} onClick={run((c) => c.toggleBulletList())} />
        <ToolButton icon={ListOrdered} label={t("toolbar.orderedList")} active={s?.ordered} disabled={off} onClick={run((c) => c.toggleOrderedList())} />
        <ToolButton icon={ListIndentDecrease} label={t("toolbar.outdent")} disabled={off} onClick={() => editor && changeIndent(editor, -1)} />
        <ToolButton icon={ListIndentIncrease} label={t("toolbar.indent")} disabled={off} onClick={() => editor && changeIndent(editor, 1)} />
        <Divider />
        <ToolButton icon={RemoveFormatting} label={t("toolbar.clear")} disabled={off} onClick={run((c) => c.unsetAllMarks().clearNodes())} />
        <ToolButton icon={LinkIcon} label={t("toolbar.link")} active={s?.link} disabled={off} onClick={() => openDialog({ kind: "link", url: String(editor?.getAttributes("link").href ?? "") })} />
        <ToolButton icon={Unlink} label={t("toolbar.unlink")} disabled={off || !s?.link} onClick={run((c) => c.extendMarkRange("link").unsetLink())} />
        <ToolButton icon={MousePointerClick} label={t("toolbar.button")} disabled={off} onClick={() => openDialog({ kind: "button", url: "", label: "", bg: "#0f766e", editing: false })} />
        <ToolButton icon={ImagePlus} label={t("toolbar.image")} disabled={off || uploading} onClick={() => imageInput.current?.click()} />
        <ToolButton icon={Table} label={t("toolbar.table")} active={s?.table} disabled={off || s?.table} onClick={run((c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }))} />
        <ToolButton icon={Minus} label={t("toolbar.divider")} disabled={off} onClick={run((c) => c.setHorizontalRule())} />
        <ToolButton icon={CodeXml} label={t("toolbar.code")} active={source !== null} disabled={!editor} onClick={toggleSource} />
        <ToolButton icon={Paperclip} label={t("toolbar.attach")} onClick={onAttach} />
        <Divider />
        <ToolButton icon={Undo2} label={t("toolbar.undo")} disabled={off || !s?.canUndo} onClick={run((c) => c.undo())} />
        <ToolButton icon={Redo2} label={t("toolbar.redo")} disabled={off || !s?.canRedo} onClick={run((c) => c.redo())} />
      </div>

      {!off && selectedNode ? (
        <div className="flex flex-wrap items-center gap-1 border-b border-slate-100 bg-white px-2 py-1 dark:border-slate-800 dark:bg-slate-950">
          {alignIcons.map(([a, icon, label]) => (
            <ToolButton key={a} icon={icon} label={label} active={selectedAlign === a} onClick={run((c) => c.updateAttributes(selectedNode, { align: a }))} />
          ))}
          {s?.image ? (
            <label className="ml-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              {t("toolbar.width")}
              <input type="range" min={60} max={600} step={10} value={Number(s.image.width) || 320} onChange={(e) => editor?.commands.updateAttributes("image", { width: Number(e.target.value), height: null })} />
              <span className="tabular-nums">{Number(s.image.width) || 320}px</span>
            </label>
          ) : null}
          {s?.button ? (
            <ToolButton icon={Pencil} label={t("toolbar.edit")} onClick={() => s.button && openDialog({ kind: "button", url: s.button.href, label: s.button.label, bg: s.button.bg, editing: true })} />
          ) : null}
          <ToolButton icon={Trash2} label={t("toolbar.remove")} onClick={run((c) => c.deleteSelection())} />
        </div>
      ) : null}

      {!off && s?.table ? (
        <div className="flex flex-wrap gap-1 border-b border-slate-100 px-2 py-1 dark:border-slate-800">
          {([
            ["addRow", run((c) => c.addRowAfter())],
            ["addColumn", run((c) => c.addColumnAfter())],
            ["deleteRow", run((c) => c.deleteRow())],
            ["deleteColumn", run((c) => c.deleteColumn())],
            ["deleteTable", run((c) => c.deleteTable())],
          ] as const).map(([key, fn]) => (
            <button key={key} type="button" onMouseDown={(e) => e.preventDefault()} onClick={fn} className="rounded px-2 py-1 text-xs text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800">
              {t(`toolbar.${key}`)}
            </button>
          ))}
        </div>
      ) : null}

      <div className={cn("rounded-b-lg bg-white", source !== null && "hidden")}>
        {editor ? <EditorContent editor={editor} /> : <div className="min-h-[320px]" />}
      </div>
      {source !== null ? (
        <textarea
          ref={sourceRef}
          value={source}
          onChange={(e) => updateSource(e.target.value)}
          aria-label={t("toolbar.code")}
          spellCheck={false}
          className="block min-h-[320px] w-full resize-y rounded-b-lg bg-slate-950 p-4 font-mono text-xs text-slate-100 outline-none"
        />
      ) : null}

      <input ref={imageInput} type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="hidden" onChange={(e) => { void onImage(e.target.files?.[0]); e.target.value = ""; }} />

      <AppModal
        open={dialog !== null}
        onClose={() => setDialog(null)}
        title={dialog?.kind === "button" ? t("toolbar.button") : t("toolbar.link")}
        size="sm"
        footer={
          <>
            <AppButton variant="secondary" onClick={() => setDialog(null)}>{t("cancel")}</AppButton>
            <AppButton onClick={applyDialog}>{t("toolbar.apply")}</AppButton>
          </>
        }
      >
        {dialog ? (
          <div className="space-y-3" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.stopPropagation(); applyDialog(); } }}>
            {dialog.kind === "button" ? (
              <div className="space-y-1.5">
                <FieldLabel htmlFor="email-btn-label">{t("toolbar.buttonLabel")}</FieldLabel>
                <input id="email-btn-label" autoFocus className={surfaceInputClassName} value={dialog.label} onChange={(e) => setDialog({ ...dialog, label: e.target.value })} />
              </div>
            ) : null}
            <div className="space-y-1.5">
              <FieldLabel htmlFor="email-link-url">{t("toolbar.url")}</FieldLabel>
              <input id="email-link-url" autoFocus={dialog.kind === "link"} placeholder="https://" className={surfaceInputClassName} value={dialog.url} onChange={(e) => setDialog({ ...dialog, url: e.target.value })} />
              <FieldErrorText>{dialogError}</FieldErrorText>
            </div>
            {dialog.kind === "button" ? (
              <div className="space-y-1.5">
                <FieldLabel htmlFor="email-btn-bg">{t("toolbar.buttonColor")}</FieldLabel>
                <input id="email-btn-bg" type="color" className="h-9 w-16 cursor-pointer rounded border border-slate-200" value={dialog.bg} onChange={(e) => setDialog({ ...dialog, bg: e.target.value })} />
              </div>
            ) : null}
          </div>
        ) : null}
      </AppModal>
    </div>
  );
}
