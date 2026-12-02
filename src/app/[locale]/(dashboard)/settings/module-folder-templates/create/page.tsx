import { notFound } from "next/navigation";
import { SurfaceShell } from "@/shared/ui";

export default async function ModuleFolderTemplatesCreatePage({
  searchParams,
}: {
  searchParams: Promise<{ module?: string }>;
}) {
  const { module: moduleId } = await searchParams;
  if (!moduleId) {
    notFound();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Dynamic Folder Templates
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Configure folder templates for module #{moduleId}.
        </p>
      </div>

      <SurfaceShell className="p-6">
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Module ID: <span className="font-mono font-medium text-slate-800 dark:text-slate-200">{moduleId}</span>
        </p>
      </SurfaceShell>
    </div>
  );
}
