"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { createGroup } from "@/features/groups/api/group.api";
import { toastApiError, toastSuccess } from "@/shared/feedback/app-toast";
import { sanitizeTitleInput } from "@/shared/form/field-input.util";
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

export function GroupAddSubgroupModal({ open, parentId, onClose, onSaved }: Props) {
  const t = useTranslations("Dashboard.groups.modal");
  const nameId = React.useId();
  const [name, setName] = React.useState("");
  const [touched, setTouched] = React.useState(false);
  const [busy, setBusy] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setName("");
    setTouched(false);
    setBusy(false);
  }, [open]);

  const invalid = touched && name.trim().length === 0;

  async function handleSave() {
    setTouched(true);
    const nextName = name.trim();
    if (!nextName || busy) return;
    setBusy(true);
    try {
      const created = await createGroup({ name: nextName, parent: parentId });
      toastSuccess(t("createdToast"));
      onSaved(created.id, nextName);
      onClose();
    } catch (error) {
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
            onChange={(e) => setName(sanitizeTitleInput(e.target.value))}
            onBlur={() => setTouched(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void handleSave();
              }
            }}
            placeholder={t("namePlaceholder")}
            className={surfaceInputClassName}
          />
          {invalid ? <p className={fieldErrorTextClassName}>{t("nameError")}</p> : null}
        </FieldGroup>
      </FormFieldRow>
    </AppModal>
  );
}
