"use client";

import React from "react";
import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Map, Trash2 } from "lucide-react";

export function TakeoffPinSnapsBlockNodeView({
  deleteNode,
  selected,
}: NodeViewProps) {
  return (
    <NodeViewWrapper
      className={`my-2 rounded-lg border px-3.5 py-3 select-none transition ${
        selected
          ? "border-blue-500 bg-blue-50/60 ring-2 ring-blue-500/20 dark:bg-blue-950/30"
          : "border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/50"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Map className="size-4 shrink-0 text-blue-600 dark:text-blue-400" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
              Takeoff Pin Snaps Snapshot
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Floor plan snapshot preview
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => deleteNode()}
          title="Remove Takeoff Pin Snaps Snapshot"
          className="rounded p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>
      <div className="mt-4 flex min-h-[240px] items-center justify-center rounded-md border border-dashed border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/70">
        <svg
          viewBox="0 0 680 280"
          role="img"
          aria-label="Floor plan with a centered snapshot"
          className="h-auto w-full max-w-[620px]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect
            x="20"
            y="20"
            width="640"
            height="240"
            rx="8"
            fill="#f8fafc"
            stroke="#94a3b8"
            strokeWidth="3"
          />
          <path
            d="M225 20v74h-70v86h70v80M455 20v62h-82v62h82v116M20 145h74v-54h62M530 260v-70h130M455 82h88v58h117"
            fill="none"
            stroke="#64748b"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          <path
            d="M225 94h-24M225 180h-24M373 144h24M455 82v24M530 190v24"
            fill="none"
            stroke="#cbd5e1"
            strokeWidth="5"
          />
          <rect
            x="270"
            y="91"
            width="140"
            height="104"
            rx="8"
            fill="#eff6ff"
            stroke="#3b82f6"
            strokeWidth="2"
            strokeDasharray="6 5"
          />
          <circle cx="298" cy="117" r="9" fill="#60a5fa" />
          <path
            d="M280 176l35-35 22 21 18-17 37 31v10H280z"
            fill="#bfdbfe"
          />
          <text
            x="340"
            y="218"
            textAnchor="middle"
            fill="#475569"
            fontSize="12"
            fontFamily="sans-serif"
          >
            Snapshot
          </text>
        </svg>
      </div>
    </NodeViewWrapper>
  );
}
