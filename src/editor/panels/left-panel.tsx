"use client";

import * as React from "react";
import { Blocks, Layers, Braces, Search } from "lucide-react";
import type { BlockType, Node } from "@/engine/schema/types";
import { useEditorStore, type LeftPanelTab } from "../store/editor-store";

const PALETTE_BLOCKS: { type: BlockType; label: string }[] = [
  { type: "section", label: "Section" },
  { type: "container", label: "Container" },
  { type: "text", label: "Text" },
  { type: "image", label: "Image" },
  { type: "button", label: "Button" },
  { type: "spacer", label: "Spacer" },
  { type: "html", label: "HTML" },
];

const MOCK_VARIABLES = Array.from({ length: 57 }, (_, i) => {
  const num = i + 1;
  const presets = [
    "customer_name",
    "customer_email",
    "customer_phone",
    "company_name",
    "project_title",
    "project_code",
    "quotation_number",
    "invoice_number",
    "due_date",
    "issue_date",
    "total_amount",
    "subtotal_amount",
    "tax_amount",
    "site_address",
    "prepared_by",
  ];
  const key = presets[i] ?? `custom_field_${num}`;
  return {
    key,
    label: key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
  };
});

function LayerTreeItem({
  node,
  depth,
  selectedId,
  onSelect,
}: {
  node: Node;
  depth: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
}) {
  const isSelected = node.id === selectedId;
  return (
    <div>
      <button
        type="button"
        onClick={() => onSelect(node.id)}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        className={`flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs transition ${
          isSelected
            ? "bg-blue-50 font-semibold text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
            : "text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        }`}
      >
        <span className="uppercase text-[10px] text-slate-400">{node.type}</span>
        <span className="truncate">{node.id}</span>
      </button>
      {node.children.map((child) => (
        <LayerTreeItem
          key={child.id}
          node={child}
          depth={depth + 1}
          selectedId={selectedId}
          onSelect={onSelect}
        />
      ))}
    </div>
  );
}

export function LeftPanel() {
  const activeTab = useEditorStore((s) => s.activeLeftTab);
  const setActiveTab = useEditorStore((s) => s.setActiveLeftTab);
  const page = useEditorStore((s) => s.page);
  const selectedId = useEditorStore((s) => s.selectedId);
  const selectNode = useEditorStore((s) => s.selectNode);
  const insertBlock = useEditorStore((s) => s.insertBlock);
  const insertVariableToken = useEditorStore((s) => s.insertVariableToken);

  const [varQuery, setVarQuery] = React.useState("");

  const filteredVars = React.useMemo(() => {
    const q = varQuery.trim().toLowerCase();
    if (!q) return MOCK_VARIABLES;
    return MOCK_VARIABLES.filter(
      (v) => v.key.toLowerCase().includes(q) || v.label.toLowerCase().includes(q),
    );
  }, [varQuery]);

  const tabs: { id: LeftPanelTab; label: string; icon: React.ReactNode }[] = [
    { id: "blocks", label: "Blocks", icon: <Blocks className="size-3.5" /> },
    { id: "layers", label: "Layers", icon: <Layers className="size-3.5" /> },
    { id: "variables", label: "Vars", icon: <Braces className="size-3.5" /> },
  ];

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
      <div className="flex border-b border-slate-200 dark:border-slate-800">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs font-medium transition ${
              activeTab === tab.id
                ? "border-b-2 border-blue-600 text-blue-600 dark:text-blue-400"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3">
        {activeTab === "blocks" ? (
          <div className="grid grid-cols-2 gap-2">
            {PALETTE_BLOCKS.map((b) => (
              <button
                key={b.type}
                type="button"
                onClick={() => insertBlock(b.type, selectedId ?? undefined)}
                className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-50/70 px-2 py-3 text-xs font-medium text-slate-700 transition hover:border-blue-400 hover:bg-blue-50/40 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-200"
              >
                {b.label}
              </button>
            ))}
          </div>
        ) : activeTab === "layers" ? (
          <LayerTreeItem
            node={page.root}
            depth={0}
            selectedId={selectedId}
            onSelect={selectNode}
          />
        ) : (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 size-3.5 text-slate-400" />
              <input
                type="text"
                value={varQuery}
                onChange={(e) => setVarQuery(e.target.value)}
                placeholder="Search 57 variables…"
                className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-2 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="space-y-1">
              {filteredVars.map((v) => (
                <button
                  key={v.key}
                  type="button"
                  onClick={() => insertVariableToken(v.key)}
                  className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs text-slate-700 hover:bg-blue-50 hover:text-blue-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <span className="truncate">{v.label}</span>
                  <code className="ml-2 shrink-0 text-[10px] text-slate-400">{`{{${v.key}}}`}</code>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
