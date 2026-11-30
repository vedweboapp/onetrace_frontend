"use client";

import * as React from "react";
import { Loader2, FolderOpen, ChevronRight } from "lucide-react";
import { useRouter } from "@/i18n/navigation";
import { AppButton, AppModal } from "@/shared/ui";
import { fetchModuleNames, type ModuleNameItem } from "@/features/modules/api/modules.api";
import { routes } from "@/shared/config/routes";

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ModuleFolderTemplatePickerModal({ open, onClose }: Props) {
  const router = useRouter();
  const [modules, setModules] = React.useState<ModuleNameItem[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    fetchModuleNames()
      .then(setModules)
      .catch(() => setError("Failed to load modules. Please try again."))
      .finally(() => setLoading(false));
  }, [open]);

  function handleSelect(module: ModuleNameItem) {
    onClose();
    router.push(routes.dashboard.settingsModuleFolderTemplatesCreate(module.value));
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title="Select a Module"
      size="sm"
      footer={
        <div className="flex justify-end">
          <AppButton type="button" variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </AppButton>
        </div>
      }
    >
      <p className="mb-4 text-sm text-slate-500 dark:text-slate-400">
        Choose a module to configure its dynamic folder templates.
      </p>

      {loading ? (
        <div className="flex items-center justify-center py-10">
          <Loader2 className="size-6 animate-spin text-slate-400" />
        </div>
      ) : error ? (
        <p className="py-6 text-center text-sm text-rose-500">{error}</p>
      ) : modules.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400 italic">No modules found.</p>
      ) : (
        <ul className="divide-y divide-slate-100 dark:divide-slate-800">
          {modules.map((mod) => (
            <li key={mod.value}>
              <button
                type="button"
                onClick={() => handleSelect(mod)}
                className="group flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900">
                  <FolderOpen className="size-4 text-slate-500 dark:text-slate-400" />
                </span>
                <span className="flex-1 text-sm font-medium text-slate-800 dark:text-slate-100">
                  {mod.label}
                </span>
                <ChevronRight className="size-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-600 dark:group-hover:text-slate-300" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </AppModal>
  );
}
