"use client";

import React from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { ShieldCheck, Trash2 } from "lucide-react";

export function RulesBlockNodeView({
  node,
  deleteNode,
  selected,
}: NodeViewProps) {
  const ruleId = node.attrs.ruleId as string | number | null;
  const ruleLabel = (node.attrs.ruleLabel as string) || "Rule";

  return (
    <NodeViewWrapper
      className={`my-2 rounded-lg border px-3.5 py-2.5 select-none transition ${
        selected
          ? "border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20 dark:bg-blue-950/30"
          : "border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/50"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <ShieldCheck className="size-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              Rule: {ruleLabel}
            </p>
            {ruleId != null ? (
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                ID: {ruleId}
              </p>
            ) : null}
          </div>
        </div>
        <button
          type="button"
          onClick={() => deleteNode()}
          title="Remove Rule"
          className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
    </NodeViewWrapper>
  );
}
