"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { AppButton, AppModal, FieldErrorText, FieldGroup, NumericInput } from "@/shared/ui";

type Props = {
  open: boolean;
  itemName: string;
  initialQuantity?: number;
  onClose: () => void;
  onConfirm: (quantity: number) => void;
};

export function QuotationAddQuantityModal({
  open,
  itemName,
  initialQuantity = 1,
  onClose,
  onConfirm,
}: Props) {
  const t = useTranslations("Dashboard.quotations.draft");
  const fieldId = React.useId();
  const [quantity, setQuantity] = React.useState(String(initialQuantity));
  const [touched, setTouched] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    setQuantity(String(initialQuantity > 0 ? initialQuantity : 1));
    setTouched(false);
  }, [open, initialQuantity]);

  const parsed = Number.parseFloat(quantity);
  const valid = Number.isFinite(parsed) && parsed > 0;
  const showError = touched && !valid;

  function handleConfirm() {
    setTouched(true);
    if (!valid) return;
    onConfirm(parsed);
  }

  return (
    <AppModal
      open={open}
      onClose={onClose}
      title={t("partsLabourQtyTitle")}
      description={t("partsLabourQtyDescription", { name: itemName })}
      size="sm"
      footer={
        <>
          <AppButton type="button" variant="secondary" size="sm" onClick={onClose}>
            {t("cancel")}
          </AppButton>
          <AppButton type="button" variant="primary" size="sm" onClick={handleConfirm}>
            {t("partsLabourAddItem")}
          </AppButton>
        </>
      }
    >
      <FieldGroup label={t("qty")} htmlFor={fieldId} required>
        <NumericInput
          id={fieldId}
          integer
          value={quantity}
          onChange={setQuantity}
          autoFocus
          invalid={showError}
          aria-label={t("qty")}
          className="w-full"
        />
        {showError ? <FieldErrorText>{t("partsLabourQtyInvalid")}</FieldErrorText> : null}
      </FieldGroup>
    </AppModal>
  );
}
