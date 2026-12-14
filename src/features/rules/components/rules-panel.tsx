"use client";

import * as React from "react";
import { useRouter } from "@/i18n/navigation";
import {
  fetchFormRenderRules,
  fetchPublishedProjectFormOptionsPage,
  type FormRenderRuleSummary,
  type ProjectFormOption,
} from "@/features/rules/api/rule.api";
import { EntityDataTable, entityCol } from "@/shared/components/entity";
import { AppButton, AppModal, ListPageSearchField, SurfaceShell, surfaceInputClassName } from "@/shared/ui";
import { routes } from "@/shared/config/routes";

function ProjectFormPickerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [forms, setForms] = React.useState<ProjectFormOption[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [hasMore, setHasMore] = React.useState(false);
  const [page, setPage] = React.useState(1);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [ruleName, setRuleName] = React.useState("");
  const [selectedId, setSelectedId] = React.useState("");
  const loadingMoreRef = React.useRef(false);
  const requestGenerationRef = React.useRef(0);

  const handleClose = () => {
    setSelectedId("");
    setSearch("");
    onClose();
  };

  React.useEffect(() => {
    if (!open) {
      requestGenerationRef.current += 1;
      loadingMoreRef.current = false;
      return;
    }
    requestGenerationRef.current += 1;
    let cancelled = false;
    void (async () => {
      try {
        setLoading(true);
        setLoadingMore(false);
        loadingMoreRef.current = false;
        setForms([]);
        setHasMore(false);
        setPage(1);
        setError(null);
        const result = await fetchPublishedProjectFormOptionsPage(search, 1);
        if (!cancelled) {
          setForms(result.items);
          setHasMore(result.hasMore);
          setPage(2);
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load project forms.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [open, search]);

  const loadNextPage = React.useCallback(async () => {
    if (!open || loading || !hasMore || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    const requestGeneration = requestGenerationRef.current;
    setLoadingMore(true);
    setError(null);
    try {
      const result = await fetchPublishedProjectFormOptionsPage(search, page);
      if (requestGeneration !== requestGenerationRef.current) return;
      setForms((current) => {
        const existingIds = new Set(current.map((form) => form.id));
        return [...current, ...result.items.filter((form) => !existingIds.has(form.id))];
      });
      setHasMore(result.hasMore);
      setPage((current) => current + 1);
    } catch (err) {
      if (requestGeneration === requestGenerationRef.current) {
        setError(err instanceof Error ? err.message : "Failed to load project forms.");
      }
    } finally {
      if (requestGeneration === requestGenerationRef.current) {
        loadingMoreRef.current = false;
        setLoadingMore(false);
      }
    }
  }, [hasMore, loading, open, page, search]);

  const handleContinue = () => {
    if (!selectedId) return;
    const base = routes.dashboard.settingsRulesCreate(selectedId);
    const trimmedName = ruleName.trim();
    const targetUrl = trimmedName
      ? `${base}${base.includes("?") ? "&" : "?"}rule_name=${encodeURIComponent(trimmedName)}`
      : base;
    handleClose();
    router.push(targetUrl);
  };

  return (
    <AppModal
      open={open}
      onClose={handleClose}
      title="Select Project Form"
      description="Choose a project form to create a render rule for."
      size="sm"
      closeOnBackdrop
      footer={
        <div className="flex justify-end gap-3">
          <AppButton type="button" variant="secondary" onClick={handleClose}>
            Cancel
          </AppButton>
          <AppButton type="button" disabled={!selectedId} onClick={handleContinue}>
            Continue
          </AppButton>
        </div>
      }
    >
      <div className="space-y-3">
        {/* Rule Name */}
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Rule Name
          </label>
          <input
            type="text"
            value={ruleName}
            onChange={(e) => setRuleName(e.target.value)}
            placeholder="Enter rule name..."
            className={surfaceInputClassName}
          />
        </div>

        {/* Search */}
        <ListPageSearchField
          value={search}
          onCommit={(value) => {
            setSelectedId("");
            setSearch(value);
          }}
          placeholder="Search forms by name..."
          ariaLabel="Search project forms"
        />

        {/* List */}
        {error && forms.length === 0 && !loading ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        ) : loading ? (
          <div className="space-y-2">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-10 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            ))}
          </div>
        ) : forms.length === 0 && !error ? (
          <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No project forms found.
          </div>
        ) : (
          <div
            className="max-h-72 space-y-1 overflow-y-auto pr-0.5"
            onScroll={(event) => {
              const element = event.currentTarget;
              if (element.scrollHeight - element.scrollTop - element.clientHeight <= 48) {
                void loadNextPage();
              }
            }}
          >
            {error ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                {error}
              </div>
            ) : null}
            {forms.map((form) => {
              const isSelected = selectedId === String(form.id);
              return (
                <button
                  key={form.id}
                  type="button"
                  onClick={() => setSelectedId(String(form.id))}
                  className={`flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors ${
                    isSelected
                      ? "border-blue-500 bg-blue-50 dark:border-blue-500 dark:bg-blue-950/30"
                      : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50"
                  }`}
                >
                  {/* Radio indicator */}
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 ${
                      isSelected
                        ? "border-blue-500 bg-blue-500"
                        : "border-slate-300 dark:border-slate-600"
                    }`}
                  >
                    {isSelected && (
                      <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    )}
                  </span>
                  <span
                    className={`font-medium ${
                      isSelected
                        ? "text-blue-700 dark:text-blue-300"
                        : "text-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {form.name}
                  </span>
                </button>
              );
            })}
            {loadingMore ? (
              <div className="py-3 text-center text-sm text-slate-500 dark:text-slate-400">
                Loading more forms...
              </div>
            ) : null}
          </div>
        )}
      </div>
    </AppModal>
  );
}

export function RulesPanel() {
  const router = useRouter();
  const [rules, setRules] = React.useState<FormRenderRuleSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [search, setSearch] = React.useState("");
  const [ruleName, setRuleName] = React.useState("");
  const [pickerOpen, setPickerOpen] = React.useState(false);

  const loadRules = React.useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const items = await fetchFormRenderRules({ dropdown: true });
      setRules(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load rules.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadRules();
  }, [loadRules]);

  const filteredRules = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rules;
    return rules.filter(
      (r) =>
        r.rule_name.toLowerCase().includes(q) ||
        r.form_name.toLowerCase().includes(q) ||
        String(r.form_id).includes(q),
    );
  }, [rules, search]);

  const columns = React.useMemo(() => {
    const col = entityCol<FormRenderRuleSummary>();
    return [
      col.custom("rule_name", "Rule Name", (row) => (
        <span className="font-medium text-slate-900 dark:text-slate-100">
          {row.rule_name || "Unnamed Rule"}
        </span>
      )),
      col.custom("form_name", "Project Form", (row) => (
        <span className="text-slate-700 dark:text-slate-300">{row.form_name}</span>
      )),
      col.custom("blocks_count", "Total Rules", (row) => (
        <span className="font-mono text-xs font-semibold text-slate-700 dark:text-slate-200">
          {row.blocks_count}
        </span>
      )),
    ];
  }, []);

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between gap-4">
        <ListPageSearchField
          value={search}
          onCommit={setSearch}
          placeholder="Search rules..."
          ariaLabel="Search rules"
        />
        <AppButton type="button" onClick={() => setPickerOpen(true)}>
          + Create Rule
        </AppButton>
      </div>

      <SurfaceShell className="rounded-none">
        {error ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
            {error}
          </div>
        ) : loading ? (
          <div className="space-y-2 p-6">
            <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
            <div className="h-8 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800" />
          </div>
        ) : filteredRules.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No rules found.
          </div>
        ) : (
          <EntityDataTable
            rows={filteredRules}
            columns={columns}
            onRowClick={(row) =>
              router.push(routes.dashboard.settingsRulesDetail(row.id))
            }
          />
        )}
      </SurfaceShell>

      <ProjectFormPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
