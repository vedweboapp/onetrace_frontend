"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/core/utils/http.util";
import { createGroup } from "@/features/groups/api/group.api";
import {
  getApiErrorDisplayMessage,
  markApiErrorToasted,
  toastApiError,
  toastSuccess,
} from "@/shared/feedback/app-toast";
import { sanitizeTitleInput } from "@/shared/form/field-input.util";
import { getApiFieldErrorMap } from "@/shared/form/report-form-api-error.util";
import {
  AppButton,
  AppModal,
  FieldGroup,
  FormFieldRow,
  RequiredMark,
  fieldErrorTextClassName,
  surfaceInputClassName,
} from "@/shared/ui";

type Props = {
  open: boolean;
  parentId: number;
  onClose: () => void;
  onSaved: (createdId: number, name: string) => void;
};

function isUniqueNameConflictMessage(message: string): boolean {
  const normalized = message.trim().toLowerCase();
  return (
    normalized.includes("unique constraint") ||
    normalized.includes("already exists") ||
    normalized.includes("ya existe")
  );
}

export function GroupAddSubgroupModal({ open, parentId, onClose, onSaved }: Props) {
  const t = useTranslations("Dashboard.groups.modal");
  const nameId = React.useId();
  const [name, setName] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [serverNameError, setServerNameError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName("");
    setTouched(false);
    setServerNameError(null);
    setBusy(false);
  }, [open]);

  const requiredInvalid = touched && name.trim().length === 0;
  const nameError = requiredInvalid ? t("nameError") : serverNameError;
  const showNameError = Boolean(nameError);

  async function handleSave() {
    setTouched(true);
    setServerNameError(null);
    const nextName = name.trim();
    if (!nextName || busy) return;
    setBusy(true);
    try {
      const created = await createGroup({ name: nextName, parent: parentId });
      toastSuccess(t("createdToast"));
      onSaved(created.id, nextName);
      onClose();
    } catch (error) {
      const fieldErrors = getApiFieldErrorMap(error);
      if (fieldErrors.name?.trim()) {
        setServerNameError(fieldErrors.name.trim());
        markApiErrorToasted(error);
        return;
      }
      const apiMessage = getApiErrorDisplayMessage(error, t("nameAlreadyExists"));
      if (isUniqueNameConflictMessage(apiMessage)) {
        // Keep the message inside the modal — toasts sit behind the backdrop blur.
        setServerNameError(t("nameAlreadyExists"));
        markApiErrorToasted(error);
        return;
      }
      toastApiError(error, t("nameError"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppModal
      open={open}
      onClose={() => {
        if (!busy) onClose();
      }}
      title={t("addSubgroupTitle")}
      size="sm"
      isBusy={busy}
      closeOnBackdrop={!busy}
      footer={
        <div className="flex justify-end gap-2">
          <AppButton type="button" variant="secondary" size="sm" disabled={busy} onClick={onClose}>
            {t("cancel")}
          </AppButton>
          <AppButton
            type="button"
            variant="primary"
            size="sm"
            loading={busy}
            disabled={busy || !name.trim()}
            onClick={() => void handleSave()}
          >
            {t("addSubgroupSave")}
          </AppButton>
        </div>
      }
    >
      <FormFieldRow>
        <FieldGroup
          label={
            <>
              {t("name")}
              <RequiredMark />
            </>
          }
          htmlFor={nameId}
        >
          <input
            id={nameId}
            type="text"
            autoFocus
            value={name}
            disabled={busy}
            aria-invalid={showNameError || undefined}
            onChange={(e) => {
              setName(sanitizeTitleInput(e.target.value));
              if (serverNameError) setServerNameError(null);
            }}
            onBlur={() => setTouched(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSave();
              }
            }}
            placeholder={t("namePlaceholder")}
            className={cn(
              surfaceInputClassName,
              showNameError && "border-red-500 focus:border-red-500 dark:border-red-500",
            )}
          />
          {showNameError ? <p className={fieldErrorTextClassName}>{nameError}</p> : null}
        </FieldGroup>
      </FormFieldRow>
    </AppModal>
  );
}
