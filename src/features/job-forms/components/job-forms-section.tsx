"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { JobFormChecklistGateModal } from "@/features/job-forms/components/job-form-checklist-gate-modal";
import { updateJobChecklists } from "@/features/jobs/api/job.api";
import type { JobChecklistItem, JobFormRef } from "@/features/jobs/types/job.types";
import {
  jobChecklistUpdatePayload,
  requiredJobChecklistsComplete,
} from "@/features/jobs/utils/job-nested-fields.util";
import { routes } from "@/shared/config/routes";
import { toastError, toastApiError } from "@/shared/feedback/app-toast";
import { cn } from "@/core/utils/http.util";
import { LineItemsCard, LineItemsCell, LineItemsRow, LineItemsTable } from "@/shared/ui";
import {
  buildJobFormFillUrl,
  saveJobFormsToSessionStorage,
} from "@/features/job-forms/utils/job-form-navigation.util";

type Props = {
  jobId: number;
  forms: JobFormRef[];
  checklists?: JobChecklistItem[];
  checklistMarked?: boolean;
  backHref?: string;
  onChecklistsUpdated?: () => void;
  /** Hide the section heading when the parent already provides a panel title. */
  hideTitle?: boolean;
};

function isSubmittedForm(form: JobFormRef): boolean {
  if (typeof form.is_submitted === "boolean") return form.is_submitted;
  return typeof form.submitted_form_id === "number" && form.submitted_form_id > 0;
}

export function JobFormsSection({
  jobId,
  forms,
  checklists = [],
  checklistMarked = false,
  backHref,
  onChecklistsUpdated,
  hideTitle = false,
}: Props) {
  const t = useTranslations("Dashboard.jobs.forms");
  const router = useRouter();
  const jobDetailHref = backHref ?? `${routes.dashboard.jobs}/${jobId}`;

  const [gateOpen, setGateOpen] = React.useState(false);
  const [gateSaving, setGateSaving] = React.useState(false);
  const [pendingHref, setPendingHref] = React.useState<string | null>(null);
  const [pendingFormLabel, setPendingFormLabel] = React.useState("");
  const [gateChecklists, setGateChecklists] = React.useState(checklists);

  const hasChecklists = checklists.length > 0;
  const checklistsComplete = requiredJobChecklistsComplete(checklists, { isMarked: checklistMarked });

  React.useEffect(() => {
    if (jobId && forms.length > 0) {
      saveJobFormsToSessionStorage(jobId, forms);
    }
  }, [jobId, forms]);

  if (forms.length === 0) return null;

  function buildFormHref(form: JobFormRef): string {
    return buildJobFormFillUrl(jobId, form, jobDetailHref);
  }

  function openForm(form: JobFormRef) {
    const submitted = isSubmittedForm(form);
    const label = form.name?.trim() || `#${form.project_form_id}`;
    const href = buildFormHref(form);

    if (submitted || !hasChecklists || checklistsComplete) {
      router.push(href);
      return;
    }

    setGateChecklists(checklists);
    setPendingHref(href);
    setPendingFormLabel(label);
    setGateOpen(true);
  }

  async function handleGateConfirm(items: JobChecklistItem[]) {
    if (!pendingHref) return;
    setGateSaving(true);
    try {
      await updateJobChecklists(jobId, jobChecklistUpdatePayload(items));
      onChecklistsUpdated?.();
      setGateOpen(false);
      router.push(pendingHref);
      setPendingHref(null);
    } catch (error) {
      toastApiError(error, t("checklistSaveError"));
    } finally {
      setGateSaving(false);
    }
  }

  return (
    <>
      <div className={hideTitle ? undefined : "mt-4"}>
        {hideTitle ? null : (
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {t("sectionTitle")}
          </p>
        )}
        <LineItemsCard>
          <LineItemsTable
            minWidth="min-w-0"
            columns={[
              { id: "name", header: "Form" },
              { id: "status", header: "Status", width: "w-36", align: "center" },
            ]}
          >
            {forms.map((form) => {
              const submitted = isSubmittedForm(form);
              const label = form.name?.trim() || `#${form.project_form_id}`;
              const checklistLocked = !submitted && hasChecklists && !checklistsComplete;

              return (
                <LineItemsRow key={`${form.id}-${form.project_form_id}`}>
                  <LineItemsCell>
                    <button
                      type="button"
                      onClick={() => openForm(form)}
                      className={cn(
                        "block w-full truncate text-left text-sm font-medium transition",
                        checklistLocked
                          ? "cursor-pointer text-slate-400 dark:text-slate-500"
                          : "text-[color:var(--dash-accent)] underline-offset-2 hover:underline",
                      )}
                    >
                      {label}
                    </button>
                  </LineItemsCell>
                  <LineItemsCell align="center">
                    <span
                      className={cn(
                        "inline-flex rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
                        submitted
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                          : checklistLocked
                            ? "bg-slate-200 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
                      )}
                    >
                      {submitted ? t("statusSubmitted") : t("statusPending")}
                    </span>
                  </LineItemsCell>
                </LineItemsRow>
              );
            })}
          </LineItemsTable>
        </LineItemsCard>
      </div>

      <JobFormChecklistGateModal
        open={gateOpen}
        formLabel={pendingFormLabel}
        checklists={gateChecklists}
        saving={gateSaving}
        onClose={() => {
          if (gateSaving) return;
          setGateOpen(false);
          setPendingHref(null);
        }}
        onConfirm={(items) => void handleGateConfirm(items)}
      />
    </>
  );
}
