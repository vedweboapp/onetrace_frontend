"use client";

import React, { useEffect, useState } from "react";
import type { Editor } from "@tiptap/react";
import { Loader2, ShieldCheck } from "lucide-react";
import { AppModal, AppButton } from "@/shared/ui";
import {
  fetchFormRenderRules,
  fetchFormRenderRulesByProjectForm,
} from "@/features/rules/api/rule.api";

type RuleOption = {
  id: number;
  label: string;
};

export function RulesModal({
  open,
  onClose,
  editor,
  formId,
}: {
  open: boolean;
  onClose: () => void;
  editor: Editor | null;
  formId?: string | number | null;
}) {
  const [rules, setRules] = useState<RuleOption[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState<string>("");

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        if (formId) {
          const res = await fetchFormRenderRulesByProjectForm(formId);
          const list = (res.groups ?? []).flatMap((g) =>
            g.rules.map((r) => ({
              id: r.id,
              label: `${r.section_code} — ${r.section_label || "Rule"}`,
            })),
          );
          if (!cancelled) setRules(list);
        } else {
          const summaries = await fetchFormRenderRules();
          const list = summaries
            .filter((s) => s.project_form != null)
            .map((s) => ({
              id: s.project_form as number,
              label: `Form #${s.project_form}`,
            }));
          if (!cancelled) setRules(list);
        }
      } catch {
        if (!cancelled) setRules([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, formId]);

  const handleInsert = () => {
    if (!editor || !selectedId) return;
    const chosen = rules.find((r) => String(r.id) === selectedId);
    if (!chosen) return;
    editor
      .chain()
      .focus()
      .insertContent({
        type: "rulesBlock",
        attrs: { ruleId: chosen.id, ruleLabel: chosen.label },
      })
      .run();
    setSelectedId("");
    onClose();
  };

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title="Insert Rule"
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <AppButton variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </AppButton>
          <AppButton size="sm" disabled={!selectedId} onClick={handleInsert}>
            Insert
          </AppButton>
        </div>
      }
    >
      <div className="space-y-3 py-1">
        <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
          Select Rule
        </label>
        {loading ? (
          <div className="flex items-center gap-2 py-3 text-xs text-slate-500">
            <Loader2 className="size-4 animate-spin" />
            <span>Loading rules…</span>
          </div>
        ) : rules.length === 0 ? (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-slate-200 p-3 text-xs text-slate-400 dark:border-slate-700">
            <ShieldCheck className="size-4" />
            <span>No rules found.</span>
          </div>
        ) : (
          <select
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          >
            <option value="">-- Select a rule --</option>
            {rules.map((r) => (
              <option key={r.id} value={String(r.id)}>
                {r.label}
              </option>
            ))}
          </select>
        )}
      </div>
    </AppModal>
  );
}
