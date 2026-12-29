"use client";

import * as React from "react";
import { Pencil, Plus } from "lucide-react";
import {
  fetchFormRenderRuleById,
  fetchProjectFormMetadata,
  updateFormRenderRuleGroup,
  type FormMetadataSection,
  type FormRenderRuleGroup,
  type FormRenderRuleItem,
} from "@/features/rules/api/rule.api";
import {
  RuleBlockCard,
  makeBlock,
  type RuleBlock,
} from "@/features/rules/components/rule-block-card";
import { DetailPageHeader } from "@/shared/components/layout/detail-page-header";
import { routes } from "@/shared/config/routes";
import { AppButton, DataTablePaginationBar } from "@/shared/ui";
import { getListPageRange } from "@/shared/utils/list-pagination-range.util";

/* ─────────────────────────── helpers ─────────────────────────── */

function SeverityBadge({ value }: { value?: string | null }) {
  const text = value ?? "";
  const color =
    text.includes("SERIOUS") || text.includes("HIGH")
      ? "bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300"
      : text.includes("MODERATE") || text.includes("MEDIUM")
      ? "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
      : text.includes("MINOR") || text.includes("LOW")
      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
      : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${color}`}
    >
      {text || "—"}
    </span>
  );
}

/* ─────────────────────── RulesList ─────────────────────────── */

function toStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map(String);
  if (typeof val === "string") {
    const trimmed = val.trim();
    if (!trimmed) return [];
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      return trimmed.split(",").map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

function parseTriggerCondition(
  val: unknown,
): { field: string; operator: string; value: string } | null {
  if (!val) return null;
  if (typeof val === "object" && "field" in val) {
    const obj = val as { field?: unknown; operator?: unknown; value?: unknown };
    return {
      field: String(obj.field ?? ""),
      operator: String(obj.operator ?? "equals"),
      value: String(obj.value ?? ""),
    };
  }
  if (typeof val === "string") {
    try {
      const parsed = JSON.parse(val);
      if (parsed && typeof parsed === "object" && "field" in parsed) {
        return {
          field: String(parsed.field ?? ""),
          operator: String(parsed.operator ?? "equals"),
          value: String(parsed.value ?? ""),
        };
      }
    } catch {
      return null;
    }
  }
  return null;
}

function parseRuleItem(val: unknown): { id: number; label: string } | null {
  if (typeof val === "number" && Number.isFinite(val)) {
    return { id: val, label: `Item #${val}` };
  }
  if (val && typeof val === "object" && "id" in val) {
    const obj = val as { id?: unknown; name?: unknown; sku?: unknown };
    if (typeof obj.id === "number" && Number.isFinite(obj.id)) {
      const name = typeof obj.name === "string" ? obj.name : `Item #${obj.id}`;
      const sku = typeof obj.sku === "string" && obj.sku ? ` (${obj.sku})` : "";
      return { id: obj.id, label: `${name}${sku}` };
    }
  }
  return null;
}

function LabeledField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-1">
        {label}
      </p>
      <div>{children}</div>
    </div>
  );
}

function RulesList({ rules }: { rules: FormRenderRuleItem[] }) {
  if (rules.length === 0) {
    return (
      <p className="px-5 py-6 text-center text-xs text-slate-500 dark:text-slate-400 italic">
        No rules configured for this group.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {rules.map((rule, idx) => (
        <div
          key={rule.id ?? idx}
          className="rounded-sm border border-slate-200 bg-white p-4 space-y-3 dark:border-slate-800 dark:bg-slate-900"
        >
          {/* Section header */}
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
              {rule.section_code}
            </span>
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {rule.section_label}
            </span>
            <span className="ml-auto text-[10px] text-slate-400 dark:text-slate-500">
              Order: {rule.display_order}
            </span>
          </div>

          {/* Fields grid */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {/* Action Fields */}
            <LabeledField label="Action Fields">
              <div className="flex flex-wrap gap-1">
                {toStringArray(rule.action_api_names).map((name, i) => (
                  <span
                    key={`${name}-${i}`}
                    className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                  >
                    {name}
                  </span>
                ))}
              </div>
            </LabeledField>

            {/* Trigger Condition */}
            <LabeledField label="Trigger Condition">
              {(() => {
                const tc = parseTriggerCondition(rule.trigger_condition);
                return tc ? (
                  <div className="flex flex-row flex-wrap items-center gap-1.5 rounded bg-blue-50/70 border border-blue-100 dark:bg-blue-950/20 dark:border-blue-900/50 px-2 py-1 text-[11px]">
                    <p className="font-mono text-blue-700 dark:text-blue-300 break-all">
                      {tc.field}
                    </p>
                    <p className="text-slate-600 dark:text-slate-400">
                      <span className="font-semibold">{tc.operator}</span>{" "}
                      &ldquo;{tc.value}&rdquo;
                    </p>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500 italic">
                    Always active
                  </span>
                );
              })()}
            </LabeledField>

            {/* Severity */}
            <LabeledField label="Severity">
              <SeverityBadge value={rule.default_severity} />
            </LabeledField>

            {/* Timescale */}
            <LabeledField label="Timescale">
              <span className="inline-flex items-center rounded-md bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300">
                {rule.default_timescale}
              </span>
            </LabeledField>

            {/* Category */}
            <LabeledField label="Category">
              <p className="text-xs text-slate-700 dark:text-slate-300">
                {rule.default_category || "—"}
              </p>
            </LabeledField>

            {rule.description && (
              <LabeledField label="Description">
                <p className="whitespace-pre-wrap text-xs text-slate-700 dark:text-slate-300">
                  {rule.description}
                </p>
              </LabeledField>
            )}

            {/* Ignore Values */}
            <LabeledField label="Ignore Values">
              <div className="flex flex-wrap gap-1">
                {toStringArray(rule.ignore_values).map((v, i) => (
                  <span
                    key={i}
                    className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                  >
                    {v === "" ? '""' : v}
                  </span>
                ))}
              </div>
            </LabeledField>

            {/* Item */}
            <LabeledField label="Prebuilt">
              {parseRuleItem(rule.items) ? (
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  {parseRuleItem(rule.items)?.label}
                </p>
              ) : (
                <span className="text-xs text-slate-400">—</span>
              )}
            </LabeledField>

            {/* Attachment */}
            <LabeledField label="Attachment">
              {rule.attachment || rule.file ? (
                <a
                  href={(rule.attachment ?? rule.file) as string}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-block max-w-full truncate text-xs text-blue-600 hover:underline dark:text-blue-400"
                >
                  {((rule.attachment ?? rule.file) as string).split("/").pop()}
                </a>
              ) : (
                <span className="text-xs text-slate-400">—</span>
              )}
            </LabeledField>
          </div>
        </div>
      ))}
    </div>
  );
}

/* ─────────────────────── RuleDetailPanel ────────────────────── */

const PAGE_SIZE_OPTIONS = [
  { value: "10", label: "10" },
  { value: "20", label: "20" },
  { value: "50", label: "50" },
];

export function RuleDetailPanel({
  ruleId,
}: {
  ruleId: string | number;
  formName?: string;
}) {
  const [groups, setGroups] = React.useState<FormRenderRuleGroup[]>([]);
  const [sections, setSections] = React.useState<FormMetadataSection[]>([]);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const [isEditing, setIsEditing] = React.useState(false);
  const [editBlocks, setEditBlocks] = React.useState<RuleBlock[]>([]);
  const [editRuleName, setEditRuleName] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [editError, setEditError] = React.useState<string | null>(null);
  const [loadingMetadata, setLoadingMetadata] = React.useState(false);

  const loadRules = React.useCallback(async () => {
    const group = await fetchFormRenderRuleById(ruleId);
    setGroups([group]);
  }, [ruleId]);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        setLoading(true);
        setError(null);
        const group = await fetchFormRenderRuleById(ruleId);
        if (!cancelled) {
          setGroups([group]);
          setPage(1);
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load rules.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ruleId]);

  const resolvedFormName =
    groups[0]?.rule_name.trim() ||
    groups[0]?.project_form_info?.name ||
    groups[0]?.dynamic_form_info?.name ||
    `Rule #${ruleId}`;

  const allRules = React.useMemo(
    () => groups.flatMap((g) => g.rules ?? []),
    [groups],
  );
  const totalRecords = allRules.length;
  const totalPages = Math.max(1, Math.ceil(totalRecords / pageSize));
  const safePage = Math.min(page, totalPages);
  const paginatedRules = React.useMemo(
    () => allRules.slice((safePage - 1) * pageSize, safePage * pageSize),
    [allRules, safePage, pageSize],
  );

  const pageRange = getListPageRange({
    current_page: safePage,
    page_size: pageSize,
    total_records: totalRecords,
  });

  const enterEditMode = React.useCallback(async () => {
    try {
      setLoadingMetadata(true);
      setEditError(null);
      const projectFormId = groups[0]?.project_form;
      if (projectFormId == null) {
        throw new Error("Project form metadata is unavailable for this rule.");
      }
      const metadata = await fetchProjectFormMetadata(projectFormId);
      if (metadata.length === 0) {
        throw new Error("No form sections were found.");
      }

      setSections(metadata);
      setEditRuleName(groups[0]?.rule_name ?? "");
      const mapped: RuleBlock[] = allRules.map((r) => {
        const matchedSection = metadata.find(
          (s) => s.code === r.section_code || s.label === r.section_label,
        );
        return makeBlock({
          ruleId: r.id,
          selectedSectionCode: matchedSection?.code ?? r.section_code,
          sectionLabelFallback: r.section_label,
          actionApiNames: toStringArray(r.action_api_names),
          defaultCategory: r.default_category ?? "",
          defaultTimescale: r.default_timescale || "3 MONTHS",
          defaultSeverity: r.default_severity || "SERIOUS BREACH",
          missingDataBehavior: "skip",
          description: r.description ?? "",
          ignoreValuesText: toStringArray(r.ignore_values).join(", "),
          hasTrigger: parseTriggerCondition(r.trigger_condition) !== null,
          triggerField: parseTriggerCondition(r.trigger_condition)?.field ?? "",
          triggerOperator: parseTriggerCondition(r.trigger_condition)?.operator ?? "equals",
          triggerValue: parseTriggerCondition(r.trigger_condition)?.value ?? "",
          attachmentUrl: r.attachment ?? r.file ?? null,
          itemId: parseRuleItem(r.items)?.id ?? null,
          itemLabel: parseRuleItem(r.items)?.label,
          isComposite: Boolean(r.is_composite),
        });
      });
      setEditBlocks(mapped.length > 0 ? mapped : [makeBlock()]);
      setIsEditing(true);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Failed to load form metadata.");
    } finally {
      setLoadingMetadata(false);
    }
  }, [allRules, groups]);

  const cancelEditMode = () => {
    setIsEditing(false);
    setEditError(null);
  };

  const updateBlock = (index: number, patch: Partial<RuleBlock>) => {
    setEditBlocks((prev) => prev.map((b, i) => (i === index ? { ...b, ...patch } : b)));
  };

  const removeBlock = (index: number) => {
    setEditBlocks((prev) => prev.filter((_, i) => i !== index));
  };

  const addBlock = () => {
    const used = new Set(editBlocks.map((b) => b.selectedSectionCode).filter(Boolean));
    const nextSection = sections.find((s) => !used.has(s.code));
    if (sections.length > 0 && !nextSection) return;
    setEditBlocks((prev) => [
      ...prev,
      makeBlock({ selectedSectionCode: nextSection?.code ?? "" }),
    ]);
  };

  const hasUnusedSections =
    sections.length === 0 ||
    sections.some((s) => !editBlocks.some((b) => b.selectedSectionCode === s.code));

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    for (let i = 0; i < editBlocks.length; i++) {
      const b = editBlocks[i];
      if (!b.selectedSectionCode) {
        setEditError(`Block ${i + 1}: please select a section.`);
        return;
      }
      if (b.actionApiNames.length === 0) {
        setEditError(`Block ${i + 1}: please select at least one action field.`);
        return;
      }
    }

    try {
      setSaving(true);
      setEditError(null);

      const keptBlockIds = new Set(
        editBlocks.map((b) => b.ruleId).filter((id): id is number => id != null),
      );
      const updates = groups.map((group) => {
        const groupBlocks = editBlocks.flatMap((block, index) => {
          const original = block.ruleId == null
            ? undefined
            : allRules.find((rule) => rule.id === block.ruleId);
          const blockGroupId =
            original?.rule ??
            groups.find((candidate) =>
              candidate.rules.some((rule) => rule.id === block.ruleId),
            )?.id ??
            groups[0]?.id;
          if (blockGroupId !== group.id) return [];

          const section = sections.find((s) => s.code === block.selectedSectionCode);
          const payload = {
            id: block.ruleId,
            dynamic_form: null,
            section_code: block.selectedSectionCode,
            section_label:
              section?.label ?? block.sectionLabelFallback ?? block.selectedSectionCode,
            display_order: index + 1,
            action_api_names: block.actionApiNames,
            trigger_condition:
              block.hasTrigger && block.triggerField.trim()
                ? {
                    field: block.triggerField.trim(),
                    operator: block.triggerOperator,
                    value: block.triggerValue,
                  }
                : null,
            default_category: block.defaultCategory.trim(),
            default_timescale: block.defaultTimescale,
            default_severity: block.defaultSeverity,
            description: block.description.trim(),
            ignore_values: block.ignoreValuesText.split(",").map((value) => value.trim()),
            items: block.itemId ?? null,
            is_composite: Boolean(block.isComposite),
            file: block.attachmentFile ?? null,
          };

          if (block.ruleId == null || !original) return [payload];

          const dirtyPayload: Record<string, unknown> = { id: block.ruleId };
          if (payload.section_code !== original.section_code) {
            dirtyPayload.section_code = payload.section_code;
          }
          if (payload.section_label !== original.section_label) {
            dirtyPayload.section_label = payload.section_label;
          }
          if (payload.display_order !== original.display_order) {
            dirtyPayload.display_order = payload.display_order;
          }
          if (
            JSON.stringify(payload.action_api_names) !==
            JSON.stringify(toStringArray(original.action_api_names))
          ) {
            dirtyPayload.action_api_names = payload.action_api_names;
          }
          if (
            JSON.stringify(payload.trigger_condition) !==
            JSON.stringify(parseTriggerCondition(original.trigger_condition))
          ) {
            dirtyPayload.trigger_condition = payload.trigger_condition;
          }
          if (payload.default_category !== (original.default_category ?? "")) {
            dirtyPayload.default_category = payload.default_category;
          }
          if (payload.default_timescale !== original.default_timescale) {
            dirtyPayload.default_timescale = payload.default_timescale;
          }
          if (payload.default_severity !== original.default_severity) {
            dirtyPayload.default_severity = payload.default_severity;
          }
          if (payload.description !== (original.description ?? "")) {
            dirtyPayload.description = payload.description;
          }
          if (
            JSON.stringify(payload.ignore_values) !==
            JSON.stringify(toStringArray(original.ignore_values))
          ) {
            dirtyPayload.ignore_values = payload.ignore_values;
          }
          if (payload.items !== (parseRuleItem(original.items)?.id ?? null)) {
            dirtyPayload.items = payload.items;
          }
          if (Boolean(block.isComposite) !== Boolean(original.is_composite)) {
            dirtyPayload.is_composite = Boolean(block.isComposite);
          }
          if (block.attachmentFile) {
            dirtyPayload.file = block.attachmentFile;
          } else if (block.attachmentUrl === null && (original.attachment ?? original.file)) {
            dirtyPayload.file = null;
          }

          return Object.keys(dirtyPayload).length > 1 ? [dirtyPayload] : [];
        });
        const removedBlockIds = group.rules
          .filter((rule) => !keptBlockIds.has(rule.id))
          .map((rule) => rule.id);
        const nextRuleName = editRuleName.trim();
        const hasRuleNameChanged = nextRuleName !== group.rule_name;
        if (
          groupBlocks.length === 0 &&
          removedBlockIds.length === 0 &&
          !hasRuleNameChanged
        ) {
          return null;
        }

        return updateFormRenderRuleGroup(group.id, {
          rule_name: nextRuleName,
          project_form: Number(group.project_form ?? ruleId),
          rule_bloks: groupBlocks,
          deleted_rule_block_ids: removedBlockIds,
        });
      });

      await Promise.all(updates.filter((update) => update !== null));

      await loadRules();
      setIsEditing(false);
    } catch (err) {
      setEditError(err instanceof Error ? err.message : "Failed to save rules.");
    } finally {
      setSaving(false);
    }
  };

  const headerActions = React.useMemo(() => {
    if (loading || error || allRules.length === 0 || isEditing) return undefined;
    return (
      <AppButton
        type="button"
        variant="secondary"
        onClick={enterEditMode}
        disabled={loadingMetadata}
        className="gap-1.5"
      >
        {loadingMetadata ? "Loading sections..." : <><Pencil className="h-3.5 w-3.5" /> Edit</>}
      </AppButton>
    );
  }, [loading, error, allRules.length, isEditing, enterEditMode, loadingMetadata]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <DetailPageHeader
        title={
          isEditing ? (
            <input
              id={`rule-name-${ruleId}`}
              type="text"
              value={editRuleName}
              onChange={(event) => setEditRuleName(event.target.value)}
              aria-label="Rule Name"
              placeholder="Enter rule name..."
              className="w-64 max-w-full min-w-0 border-b border-slate-300 bg-transparent px-0 py-0 text-sm font-semibold leading-tight text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-600 dark:text-slate-100 dark:focus:border-blue-400"
            />
          ) : (
            resolvedFormName
          )
        }
        subtitle={isEditing ? "Editing Form Render Rules" : "Form Render Rules"}
        backHref={routes.dashboard.settingsRules}
        backAriaLabel="Back to rules"
        actions={headerActions}
      />

      {!isEditing && editError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {editError}
        </div>
      )}

      {/* Content */}
      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      ) : loading ? (
        <div className="space-y-3">
          {[...Array(2)].map((_, i) => (
            <div
              key={i}
              className="h-48 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
            />
          ))}
        </div>
      ) : isEditing ? (
        <form onSubmit={handleSaveEdit} className="space-y-4">
          {editError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
              {editError}
            </div>
          )}

          {editBlocks.map((block, index) => {
            const usedByOthers = new Set(
              editBlocks
                .filter((_, i) => i !== index)
                .map((b) => b.selectedSectionCode)
                .filter(Boolean),
            );
            return (
              <RuleBlockCard
                key={block.id}
                block={block}
                index={index}
                total={editBlocks.length}
                sections={sections}
                usedSectionCodes={usedByOthers}
                includeUsedSections
                onChange={(patch) => updateBlock(index, patch)}
                onRemove={() => removeBlock(index)}
              />
            );
          })}

          {hasUnusedSections && (
            <button
              type="button"
              onClick={addBlock}
              className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-3 text-sm font-medium text-slate-500 transition-colors hover:border-blue-400 hover:text-blue-600 dark:border-slate-700 dark:hover:border-blue-500 dark:hover:text-blue-400"
            >
              <Plus className="h-4 w-4" />
              Add Block
            </button>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <AppButton
              type="button"
              variant="secondary"
              onClick={cancelEditMode}
              disabled={saving}
            >
              Cancel
            </AppButton>
            <AppButton type="submit" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </AppButton>
          </div>
        </form>
      ) : allRules.length === 0 ? (
        <div className="rounded-sm border border-slate-200 bg-white p-12 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          No rules found for this form.
        </div>
      ) : (
        <div className="space-y-4">
          <RulesList rules={paginatedRules} />

          <DataTablePaginationBar
            pagination={{
              current_page: safePage,
              total_pages: totalPages,
              total_records: totalRecords,
            }}
            summary={`Showing ${pageRange.start}–${pageRange.end} of ${totalRecords}`}
            prevLabel="Previous"
            nextLabel="Next"
            onPrev={() => setPage((p) => Math.max(1, p - 1))}
            onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
            onPageSelect={(p) => setPage(p)}
            pageSizeControl={{
              listLabel: "Rows per page",
              value: pageSize,
              options: PAGE_SIZE_OPTIONS,
              onChange: (nextSize) => {
                setPageSize(nextSize);
                setPage(1);
              },
              disabled: loading,
            }}
            className="rounded-sm border border-slate-200 dark:border-slate-800"
          />
        </div>
      )}
    </div>
  );
}
