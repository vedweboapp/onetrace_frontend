"use client";

import * as React from "react";
import { Trash2 } from "lucide-react";
import type { FormMetadataSection } from "@/features/rules/api/rule.api";
import { CheckmarkSelect } from "@/shared/ui";
import { fetchItemsPage } from "@/features/items/api/item.api";
import type { Item } from "@/features/items/types/item.types";
import {
  EXCLUDED_TRIGGER_FIELD_TYPES,
  MISSING_DATA_OPTIONS,
  SEVERITY_OPTIONS,
  TIMESCALE_OPTIONS,
  TRIGGER_OPERATORS,
} from "@/features/rules/constants/rule-form.constants";
import {
  AppButton,
  FieldLabel,
  MultiCheckSelect,
  SurfaceShell,
  surfaceInputClassName,
  surfaceSelectClassName,
} from "@/shared/ui";

export type RuleBlock = {
  id: string;
  ruleId?: number;
  selectedSectionCode: string;
  sectionLabelFallback?: string;
  actionApiNames: string[];
  attachmentFile?: File | null;
  attachmentUrl?: string | null;
  itemId?: number | null;
  itemLabel?: string;
  isComposite?: boolean;
  defaultCategory: string;
  defaultTimescale: string;
  defaultSeverity: string;
  missingDataBehavior: string;
  description: string;
  ignoreValuesText: string;
  hasTrigger: boolean;
  triggerField: string;
  triggerOperator: string;
  triggerValue: string;
};

export function makeBlock(overrides?: Partial<RuleBlock>): RuleBlock {
  return {
    id: Math.random().toString(36).slice(2),
    selectedSectionCode: "",
    actionApiNames: [],
    defaultCategory: "Maintenance: Fire Door Repair",
    defaultTimescale: "3 MONTHS",
    defaultSeverity: "SERIOUS BREACH",
    missingDataBehavior: "skip",
    description: "",
    ignoreValuesText: "1, , None",
    hasTrigger: false,
    triggerField: "",
    triggerOperator: "equals",
    triggerValue: "",
    ...overrides,
  };
}

export function RuleBlockCard({
  block,
  index,
  total,
  sections,
  usedSectionCodes,
  includeUsedSections = false,
  onChange,
  onRemove,
}: {
  block: RuleBlock;
  index: number;
  total: number;
  sections: FormMetadataSection[];
  usedSectionCodes: Set<string>;
  includeUsedSections?: boolean;
  onChange: (patch: Partial<RuleBlock>) => void;
  onRemove: () => void;
}) {
  const availableSections = React.useMemo(() => {
    const filtered = includeUsedSections
      ? sections
      : sections.filter(
          (s) => s.code === block.selectedSectionCode || !usedSectionCodes.has(s.code),
        );
    if (
      block.selectedSectionCode &&
      !filtered.some((s) => s.code === block.selectedSectionCode)
    ) {
      return [
        {
          id: block.selectedSectionCode,
          code: block.selectedSectionCode,
          label: block.sectionLabelFallback ?? block.selectedSectionCode,
          fields: [],
        },
        ...filtered,
      ];
    }
    return filtered;
  }, [
    sections,
    block.selectedSectionCode,
    block.sectionLabelFallback,
    usedSectionCodes,
    includeUsedSections,
  ]);

  const currentSection = sections.find((s) => s.code === block.selectedSectionCode);
  const allFields = React.useMemo(() => sections.flatMap((s) => s.fields), [sections]);
  const attachmentInputRef = React.useRef<HTMLInputElement | null>(null);
  const itemMode: "items" | "composite" = block.isComposite ? "composite" : "items";
  const [itemOptions, setItemOptions] = React.useState<
    { value: string; label: string }[]
  >([]);
  const itemSearchTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastItemQueryRef = React.useRef<string | null>(null);

  const loadItemOptions = React.useCallback(
    (query: string, mode: "items" | "composite" = itemMode) => {
      const trimmed = query.trim();
      const cacheKey = `${mode}:${trimmed}`;
      if (lastItemQueryRef.current === cacheKey) return;
      lastItemQueryRef.current = cacheKey;
      if (itemSearchTimerRef.current) clearTimeout(itemSearchTimerRef.current);
      itemSearchTimerRef.current = setTimeout(async () => {
        try {
          const res = await fetchItemsPage(1, 20, {
            ...(trimmed ? { search: trimmed } : {}),
            ...(mode === "composite" ? { isComposite: true } : {}),
          });
          setItemOptions(
            (res.items ?? []).map((it) => ({ value: String(it.id), label: it.name })),
          );
        } catch {
          setItemOptions([]);
        }
      }, 250);
    },
    [itemMode],
  );

  const handleItemOpenChange = React.useCallback(
    (isOpen: boolean) => {
      if (isOpen && lastItemQueryRef.current === null) {
        loadItemOptions("", itemMode);
      }
    },
    [loadItemOptions, itemMode],
  );
  const triggerableFields = React.useMemo(
    () =>
      (currentSection?.fields || []).filter(
        (f) => !EXCLUDED_TRIGGER_FIELD_TYPES.has(f.field_type),
      ),
    [currentSection],
  );
  const selectedTriggerField = triggerableFields.find(
    (f) => f.api_name === block.triggerField,
  );
  const availableActionFields =
    currentSection && currentSection.fields.length > 0
      ? currentSection.fields
      : allFields;

  const actionOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const field of availableActionFields) {
      map.set(field.api_name, `${field.label} (${field.api_name})`);
    }
    for (const name of block.actionApiNames) {
      if (!map.has(name)) {
        map.set(name, name);
      }
    }
    return Array.from(map.entries()).map(([value, label]) => ({ value, label }));
  }, [availableActionFields, block.actionApiNames]);

  const handleTriggerFieldChange = (apiName: string) => {
    const field = triggerableFields.find((f) => f.api_name === apiName);
    let nextValue = "";
    if (field?.options && field.options.length > 0) {
      nextValue = field.options[0];
    } else if (field?.field_type === "checkbox") {
      nextValue = "true";
    }
    onChange({ triggerField: apiName, triggerValue: nextValue });
  };

  const handleSectionChange = (code: string) => {
    onChange({
      selectedSectionCode: code,
      actionApiNames: [],
      triggerField: "",
      triggerValue: "",
    });
  };

  return (
    <SurfaceShell className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900/50">
      {/* Card header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center justify-center rounded-md bg-blue-50 px-2.5 py-1 font-mono text-sm font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
            c{index + 1}
          </span>
          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Rule Block {index + 1}
          </span>
        </div>
        {total > 1 && (
          <AppButton
            type="button"
            variant="ghost"
            onClick={onRemove}
            aria-label="Remove block"
            className="px-2 text-red-500 hover:text-red-600"
          >
            <Trash2 className="h-4 w-4" />
          </AppButton>
        )}
      </div>

      {/* Trigger Condition — always visible at top */}
      <div className="space-y-3 pb-2 border-b border-slate-200 dark:border-slate-800">
        <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={block.hasTrigger}
            onChange={(e) => {
              const checked = e.target.checked;
              onChange(
                checked
                  ? { hasTrigger: true }
                  : {
                      hasTrigger: false,
                      triggerField: "",
                      triggerOperator: "equals",
                      triggerValue: "",
                    },
              );
            }}
          />
          Add Trigger Condition (optional)
        </label>
        {block.hasTrigger && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <FieldLabel>Section</FieldLabel>
              {availableSections.length > 0 ? (
                <select
                  value={block.selectedSectionCode}
                  onChange={(e) => handleSectionChange(e.target.value)}
                  className={surfaceSelectClassName}
                >
                  <option value="">-- Select a section --</option>
                  {availableSections.map((sec, idx) => (
                    <option key={`${sec.code}-${idx}`} value={sec.code}>
                      {sec.label}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="text-xs text-slate-500 italic">No sections available.</p>
              )}
            </div>
            <div>
              <FieldLabel>Trigger Field</FieldLabel>
              {triggerableFields.length > 0 ? (
                <select
                  value={block.triggerField}
                  onChange={(e) => handleTriggerFieldChange(e.target.value)}
                  className={surfaceSelectClassName}
                >
                  <option value="">-- Select field --</option>
                  {triggerableFields.map((f, idx) => (
                    <option key={`${f.api_name}-${idx}`} value={f.api_name}>
                      {f.label} ({f.api_name})
                    </option>
                  ))}
                </select>
              ) : (
                <select value="" disabled className={surfaceSelectClassName}>
                  <option>
                    {currentSection ? "No triggerable fields in this section" : "Select a section first"}
                  </option>
                </select>
              )}
            </div>
            <div>
              <FieldLabel>Operator</FieldLabel>
              <select
                value={block.triggerOperator}
                onChange={(e) => onChange({ triggerOperator: e.target.value })}
                className={surfaceSelectClassName}
              >
                {TRIGGER_OPERATORS.map((op) => (
                  <option key={op} value={op}>
                    {op}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Value</FieldLabel>
              {selectedTriggerField && selectedTriggerField.options.length > 0 ? (
                <select
                  value={block.triggerValue}
                  onChange={(e) => onChange({ triggerValue: e.target.value })}
                  className={surfaceSelectClassName}
                >
                  <option value="">-- Select value --</option>
                  {selectedTriggerField.options.map((opt, idx) => (
                    <option key={`${opt}-${idx}`} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : selectedTriggerField?.field_type === "checkbox" ? (
                <select
                  value={block.triggerValue}
                  onChange={(e) => onChange({ triggerValue: e.target.value })}
                  className={surfaceSelectClassName}
                >
                  <option value="true">true</option>
                  <option value="false">false</option>
                </select>
              ) : selectedTriggerField?.field_type === "date" ? (
                <input
                  type="date"
                  value={block.triggerValue}
                  onChange={(e) => onChange({ triggerValue: e.target.value })}
                  className={surfaceInputClassName}
                />
              ) : selectedTriggerField?.field_type === "datetime" ? (
                <input
                  type="datetime-local"
                  value={block.triggerValue}
                  onChange={(e) => onChange({ triggerValue: e.target.value })}
                  className={surfaceInputClassName}
                />
              ) : selectedTriggerField &&
                ["number", "decimal", "currency", "percent"].includes(
                  selectedTriggerField.field_type,
                ) ? (
                <input
                  type="number"
                  value={block.triggerValue}
                  onChange={(e) => onChange({ triggerValue: e.target.value })}
                  className={surfaceInputClassName}
                />
              ) : (
                <input
                  type="text"
                  value={block.triggerValue}
                  onChange={(e) => onChange({ triggerValue: e.target.value })}
                  className={surfaceInputClassName}
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Rule fields are only editable when this block has a trigger condition. */}
      {block.hasTrigger && (
        <>
          <div>
            <FieldLabel>Description</FieldLabel>
            <textarea
              name="description"
              value={block.description}
              onChange={(e) => onChange({ description: e.target.value })}
              placeholder="Write a description for this rule block..."
              rows={3}
              className={`${surfaceInputClassName} resize-y`}
            />
          </div>

          {/* Action Fields */}
          <div>
            <FieldLabel>Action Fields</FieldLabel>
            <MultiCheckSelect
              options={actionOptions}
              values={block.actionApiNames}
              onChange={(vals) => onChange({ actionApiNames: vals })}
              listLabel="Section Fields"
              placeholder="Select action fields..."
              searchPlaceholder="Search fields..."
              disabled={actionOptions.length === 0}
            />
          </div>

          {/* Attachment (file upload) + Item — side by side on desktop */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <FieldLabel>Attachment</FieldLabel>
              <div className="flex items-center gap-2">
                <input
                  ref={attachmentInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    if (file && !file.type.startsWith("image/")) {
                      e.target.value = "";
                      onChange({ attachmentFile: null });
                      return;
                    }
                    onChange({ attachmentFile: file });
                  }}
                  className="hidden"
                />
                <div className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => attachmentInputRef.current?.click()}
                    className="shrink-0 rounded bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  >
                    Choose File
                  </button>
                  {block.attachmentFile ? (
                    <span className="truncate text-slate-700 dark:text-slate-200">
                      {block.attachmentFile.name}
                    </span>
                  ) : block.attachmentUrl ? (
                    <a
                      href={block.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="truncate text-blue-600 hover:underline dark:text-blue-400"
                    >
                      {block.attachmentUrl.split("/").pop()}
                    </a>
                  ) : (
                    <span className="truncate text-slate-400">No file chosen</span>
                  )}
                </div>
                {block.attachmentFile || block.attachmentUrl ? (
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ attachmentFile: null, attachmentUrl: null });
                      if (attachmentInputRef.current) {
                        attachmentInputRef.current.value = "";
                      }
                    }}
                    title="Remove attachment"
                    className="shrink-0 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-rose-600 transition hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    Remove
                  </button>
                ) : null}
              </div>
            </div>

            <div>
              <FieldLabel>Prebuilt</FieldLabel>
              <div className="flex items-center gap-2">
                <div className="inline-flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      if (itemMode === "items") return;
                      lastItemQueryRef.current = null;
                      onChange({ itemId: null, itemLabel: undefined, isComposite: false });
                      loadItemOptions("", "items");
                    }}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                      itemMode === "items"
                        ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    }`}
                  >
                    Items
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (itemMode === "composite") return;
                      lastItemQueryRef.current = null;
                      onChange({ itemId: null, itemLabel: undefined, isComposite: true });
                      loadItemOptions("", "composite");
                    }}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                      itemMode === "composite"
                        ? "bg-white text-slate-900 shadow-sm dark:bg-slate-900 dark:text-slate-100"
                        : "text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    }`}
                  >
                    Prebuilt
                  </button>
                </div>
                <div className="min-w-0 flex-1">
                  <CheckmarkSelect
                    options={itemOptions}
                    value={block.itemId != null ? String(block.itemId) : ""}
                    fallbackLabel={block.itemLabel}
                    onChange={(val) => {
                      const num = val ? Number(val) : null;
                      const found = itemOptions.find((o) => o.value === val);
                      onChange({ itemId: num, itemLabel: found?.label });
                    }}
                    searchable
                    clearable
                    emptyLabel={
                      itemMode === "composite"
                        ? "Select a prebuilt item..."
                        : "Select an item..."
                    }
                    searchPlaceholder={
                      itemMode === "composite"
                        ? "Search prebuilt items..."
                        : "Search items..."
                    }
                    onOpenChange={handleItemOpenChange}
                    onSearchChange={loadItemOptions}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Timescale / Severity */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel>Default Timescale</FieldLabel>
              <select
                value={block.defaultTimescale}
                onChange={(e) => onChange({ defaultTimescale: e.target.value })}
                className={surfaceSelectClassName}
              >
                {TIMESCALE_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Default Severity</FieldLabel>
              <select
                value={block.defaultSeverity}
                onChange={(e) => onChange({ defaultSeverity: e.target.value })}
                className={surfaceSelectClassName}
              >
                {SEVERITY_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Category + Ignore Values */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <FieldLabel>Default Category</FieldLabel>
              <input
                type="text"
                value={block.defaultCategory}
                onChange={(e) => onChange({ defaultCategory: e.target.value })}
                className={surfaceInputClassName}
              />
            </div>

            <div>
              <FieldLabel>Ignore Values (comma-separated)</FieldLabel>
              <input
                type="text"
                value={block.ignoreValuesText}
                onChange={(e) => onChange({ ignoreValuesText: e.target.value })}
                placeholder="1, , None"
                className={`${surfaceInputClassName} font-mono`}
              />
            </div>
          </div>
        </>
      )}
    </SurfaceShell>
  );
}


function ItemSingleSelect({
  value,
  selectedLabel,
  onChange,
}: {
  value: number | null;
  selectedLabel?: string;
  onChange: (id: number | null, label?: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [search, setSearch] = React.useState("");
  const [items, setItems] = React.useState<Item[]>([]);
  const [page, setPage] = React.useState(1);
  const [hasMore, setHasMore] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [open]);

  const loadPage = React.useCallback(
    async (pageNum: number, query: string, append: boolean) => {
      setLoading(true);
      try {
        const res = await fetchItemsPage(pageNum, 20, query ? { search: query } : undefined);
        const rows = res.items ?? [];
        setItems((prev) => (append ? [...prev, ...rows] : rows));
        setPage(pageNum);
        setHasMore(
          Boolean(res.pagination && pageNum < (res.pagination.total_pages ?? 1)),
        );
      } catch {
        if (!append) setItems([]);
        setHasMore(false);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  React.useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      void loadPage(1, search.trim(), false);
    }, 250);
    return () => clearTimeout(timer);
  }, [open, search, loadPage]);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    if (!hasMore || loading) return;
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 24) {
      void loadPage(page + 1, search.trim(), true);
    }
  };

  const displayLabel =
    selectedLabel ||
    items.find((it) => it.id === value)?.name ||
    (value != null ? `Item #${value}` : "");

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 outline-none transition hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        <span className={displayLabel ? "truncate" : "truncate text-slate-400"}>
          {displayLabel || "Select an item..."}
        </span>
        {value != null ? (
          <span
            role="button"
            tabIndex={0}
            onClick={(e) => {
              e.stopPropagation();
              onChange(null, undefined);
            }}
            className="ml-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            ×
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
          <div className="border-b border-slate-100 p-2 dark:border-slate-800">
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search items..."
              className="w-full rounded border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div onScroll={handleScroll} className="max-h-52 overflow-y-auto py-1">
            {items.length === 0 && !loading ? (
              <div className="px-3 py-2 text-xs text-slate-400">No items found.</div>
            ) : (
              items.map((it) => {
                const isSelected = it.id === value;
                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => {
                      onChange(it.id, it.name);
                      setOpen(false);
                    }}
                    className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition hover:bg-slate-100 dark:hover:bg-slate-800 ${
                      isSelected
                        ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                        : "text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    <span className="truncate">{it.name}</span>
                    {isSelected ? <span className="ml-2 text-blue-600">✓</span> : null}
                  </button>
                );
              })
            )}
            {loading ? (
              <div className="px-3 py-2 text-center text-[11px] text-slate-400">
                Loading…
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
