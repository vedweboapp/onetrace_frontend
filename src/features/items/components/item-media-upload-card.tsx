"use client";

import * as React from "react";
import { ImagePlus, Upload, X } from "lucide-react";
import { cn } from "@/core/utils/http.util";

export type ItemMediaDraft = {
  frontFile: File | null;
  frontUrl: string | null;
  frontRemoved: boolean;
  rearFile: File | null;
  rearUrl: string | null;
  rearRemoved: boolean;
  otherExistingUrls: string[];
  otherFiles: File[];
};

export function createEmptyItemMediaDraft(): ItemMediaDraft {
  return {
    frontFile: null,
    frontUrl: null,
    frontRemoved: false,
    rearFile: null,
    rearUrl: null,
    rearRemoved: false,
    otherExistingUrls: [],
    otherFiles: [],
  };
}

export function extractOtherImageUrls(
  raw: Array<string | { id?: number; url?: string; image?: string; file?: string; file_url?: string }> | null | undefined,
): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry === "string" && entry.trim()) {
      out.push(entry.trim());
    } else if (entry && typeof entry === "object") {
      const u = entry.url ?? entry.image ?? entry.file_url ?? entry.file;
      if (typeof u === "string" && u.trim()) out.push(u.trim());
    }
  }
  return out;
}

const MAX_IMAGES = 15;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  return url;
}

function SingleViewSlot({
  label,
  buttonText,
  previewUrl,
  disabled,
  onPick,
  onClear,
}: {
  label: string;
  buttonText: string;
  previewUrl: string | null;
  disabled?: boolean;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{label}</p>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        disabled={disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f && f.size <= MAX_FILE_BYTES) onPick(f);
        }}
      />
      {previewUrl ? (
        <div className="group relative flex h-24 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={previewUrl} alt={label} className="h-full w-full object-contain p-1" />
          {!disabled ? (
            <button
              type="button"
              onClick={onClear}
              aria-label={`Remove ${label}`}
              className="absolute right-1 top-1 inline-flex size-5 items-center justify-center rounded-full bg-slate-900/75 text-white opacity-90 transition hover:bg-red-600"
            >
              <X className="size-3" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          className="flex h-24 w-full flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-2 text-center text-xs font-medium text-slate-600 transition hover:border-[color:var(--dash-accent)] hover:bg-[color:var(--dash-accent)]/[0.04] hover:text-[color:var(--dash-accent)] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/40 dark:text-slate-300"
        >
          <Upload className="size-3.5 shrink-0" aria-hidden />
          <span>{buttonText}</span>
        </button>
      )}
    </div>
  );
}

/**
 * Zoho-style side media uploader: Front & Rear stacked on the left,
 * Other Images drag-and-drop multi-upload on the right.
 */
export function ItemMediaUploadCard({
  value,
  onChange,
  disabled,
  className,
}: {
  value: ItemMediaDraft;
  onChange: (next: ItemMediaDraft) => void;
  disabled?: boolean;
  className?: string;
}) {
  const otherInputRef = React.useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = React.useState(false);

  const frontObjectUrl = useObjectUrl(value.frontFile);
  const rearObjectUrl = useObjectUrl(value.rearFile);
  const frontPreview = frontObjectUrl ?? (value.frontRemoved ? null : value.frontUrl);
  const rearPreview = rearObjectUrl ?? (value.rearRemoved ? null : value.rearUrl);

  const [otherObjectUrls, setOtherObjectUrls] = React.useState<string[]>([]);
  React.useEffect(() => {
    const urls = value.otherFiles.map((f) => URL.createObjectURL(f));
    setOtherObjectUrls(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [value.otherFiles]);

  const totalCount =
    (frontPreview ? 1 : 0) +
    (rearPreview ? 1 : 0) +
    value.otherExistingUrls.length +
    value.otherFiles.length;

  function appendOtherFiles(list: FileList | File[]) {
    const remaining = Math.max(0, MAX_IMAGES - totalCount);
    if (remaining === 0) return;
    const valid = Array.from(list)
      .filter((f) => f.type.startsWith("image/") && f.size <= MAX_FILE_BYTES)
      .slice(0, remaining);
    if (valid.length === 0) return;
    onChange({ ...value, otherFiles: [...value.otherFiles, ...valid] });
  }

  return (
    <div
      className={cn(
        "rounded-xl border border-slate-200 bg-white p-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:border-slate-800 dark:bg-slate-950",
        className,
      )}
    >
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-3">
          <SingleViewSlot
            label="Front"
            buttonText="Upload Front Image"
            previewUrl={frontPreview}
            disabled={disabled}
            onPick={(file) => onChange({ ...value, frontFile: file, frontRemoved: false })}
            onClear={() => onChange({ ...value, frontFile: null, frontRemoved: true })}
          />
          <SingleViewSlot
            label="Rear"
            buttonText="Upload Rear Image"
            previewUrl={rearPreview}
            disabled={disabled}
            onPick={(file) => onChange({ ...value, rearFile: file, rearRemoved: false })}
            onClear={() => onChange({ ...value, rearFile: null, rearRemoved: true })}
          />
        </div>

        <div className="flex flex-col space-y-1">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">Other Images</p>
          <input
            ref={otherInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            disabled={disabled}
            onChange={(e) => {
              if (e.target.files) appendOtherFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <div
            onDragOver={(e) => {
              e.preventDefault();
              if (!disabled) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!disabled && e.dataTransfer.files) appendOtherFiles(e.dataTransfer.files);
            }}
            onClick={() => (!disabled ? otherInputRef.current?.click() : undefined)}
            role="button"
            tabIndex={disabled ? -1 : 0}
            onKeyDown={(e) => {
              if (!disabled && (e.key === "Enter" || e.key === " ")) {
                e.preventDefault();
                otherInputRef.current?.click();
              }
            }}
            className={cn(
              "flex min-h-[12.75rem] flex-1 cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-4 text-center transition",
              dragging
                ? "border-[color:var(--dash-accent)] bg-[color:var(--dash-accent)]/[0.06]"
                : "border-slate-300 bg-slate-50/60 hover:border-[color:var(--dash-accent)] hover:bg-[color:var(--dash-accent)]/[0.03] dark:border-slate-700 dark:bg-slate-900/40",
              disabled && "pointer-events-none opacity-50",
            )}
          >
            <span className="inline-flex size-8 items-center justify-center rounded-full bg-[color:var(--dash-accent)]/10 text-[color:var(--dash-accent)]">
              <ImagePlus className="size-4" aria-hidden />
            </span>
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-100">
              Drag &amp; Drop Images
            </p>
            <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
              Up to {MAX_IMAGES} images including front, rear and other images, max 5 MB each.
            </p>
          </div>
        </div>
      </div>

      {value.otherExistingUrls.length > 0 || otherObjectUrls.length > 0 ? (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          {value.otherExistingUrls.map((url, idx) => (
            <div
              key={`existing-${idx}`}
              className="relative size-14 overflow-hidden rounded-md border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Other ${idx + 1}`} className="h-full w-full object-cover" />
              {!disabled ? (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...value,
                      otherExistingUrls: value.otherExistingUrls.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label="Remove image"
                  className="absolute right-0.5 top-0.5 inline-flex size-4 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-red-600"
                >
                  <X className="size-2.5" aria-hidden />
                </button>
              ) : null}
            </div>
          ))}
          {otherObjectUrls.map((url, idx) => (
            <div
              key={`new-${idx}`}
              className="relative size-14 overflow-hidden rounded-md border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`New ${idx + 1}`} className="h-full w-full object-cover" />
              {!disabled ? (
                <button
                  type="button"
                  onClick={() =>
                    onChange({
                      ...value,
                      otherFiles: value.otherFiles.filter((_, i) => i !== idx),
                    })
                  }
                  aria-label="Remove image"
                  className="absolute right-0.5 top-0.5 inline-flex size-4 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-red-600"
                >
                  <X className="size-2.5" aria-hidden />
                </button>
              ) : null}
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Read-only gallery for Item / Prebuild detail screens. */
export function ItemMediaGallery({
  frontView,
  rearView,
  otherImages,
}: {
  frontView?: string | null;
  rearView?: string | null;
  otherImages?: Array<string | { id?: number; url?: string; image?: string; file?: string; file_url?: string }> | null;
}) {
  const others = extractOtherImageUrls(otherImages);
  if (!frontView && !rearView && others.length === 0) return null;

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
      {frontView ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Front View</p>
          <a
            href={frontView}
            target="_blank"
            rel="noreferrer"
            className="block overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={frontView} alt="Front View" className="h-36 w-full object-contain p-1.5" />
          </a>
        </div>
      ) : null}
      {rearView ? (
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Rear View</p>
          <a
            href={rearView}
            target="_blank"
            rel="noreferrer"
            className="block overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={rearView} alt="Rear View" className="h-36 w-full object-contain p-1.5" />
          </a>
        </div>
      ) : null}
      {others.length > 0 ? (
        <div className="space-y-1.5 sm:col-span-3">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Other Images</p>
          <div className="flex flex-wrap gap-2.5">
            {others.map((url, idx) => (
              <a
                key={idx}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="block size-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt={`Other ${idx + 1}`} className="h-full w-full object-cover" />
              </a>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
