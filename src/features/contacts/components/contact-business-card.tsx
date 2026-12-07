"use client";

import { useTranslations } from "next-intl";
import { updateContact } from "@/features/contacts/api/contact.api";
import type { Contact } from "@/features/contacts/types/contact.types";
import {
  getContactClientId,
  getContactType,
  getContactVendorId,
} from "@/features/contacts/utils/contact-nested-fields.util";
import { DetailEntityLink } from "@/shared/components/entity";
import { DetailBusinessCard } from "@/shared/components/layout/detail-business-card";
import { DetailEditableField } from "@/shared/components/layout/detail-editable-field";
import { DetailActiveStatusField } from "@/shared/components/layout/detail-metric-card";
import { routes } from "@/shared/config/routes";
import { useDetailPatch } from "@/shared/hooks/use-entity-detail-screen";
import type { CheckmarkSelectOption } from "@/shared/ui/checkmark-select";

type Props = {
  detail: Contact;
  clientName?: string;
  vendorName?: string;
  clientOptions: CheckmarkSelectOption[];
  vendorOptions: CheckmarkSelectOption[];
  contactTypeOptions: CheckmarkSelectOption[];
  onSaved?: () => void;
};

/** Editable Business Card for contact detail (fields not repeated in Overview). */
export function ContactBusinessCard({
  detail,
  clientName,
  vendorName,
  clientOptions,
  vendorOptions,
  contactTypeOptions,
  onSaved,
}: Props) {
  const t = useTranslations("Dashboard.contacts");
  const tActions = useTranslations("Dashboard.common.actions");
  const contactType = getContactType(detail);
  const clientId = getContactClientId(detail);
  const vendorId = getContactVendorId(detail);

  const patchField = useDetailPatch(
    (body: Parameters<typeof updateContact>[1]) => updateContact(detail.id, body),
    { success: t("updatedToast"), error: t("toggleActiveError") },
    onSaved,
  );

  return (
    <DetailBusinessCard
      fields={[
        {
          key: "type",
          node: (
            <DetailEditableField
              label={t("fields.contactType")}
              value={contactType}
              kind="select"
              options={contactTypeOptions}
              required
              locked
              requiredMessage={t("validation.contactType")}
              editAriaLabel={tActions("edit")}
            >
              {contactType === "vendor" ? t("tabs.vendor") : t("tabs.client")}
            </DetailEditableField>
          ),
        },
        {
          key: "parent",
          node:
            contactType === "vendor" ? (
              <DetailEditableField
                label={t("fields.vendor")}
                value={vendorId != null ? String(vendorId) : ""}
                kind="select"
                options={vendorOptions}
                selectSearchable
                required
                requiredMessage={t("validation.vendor")}
                editAriaLabel={tActions("edit")}
                onSave={(next) => patchField({ vendor: Number(next), contact_type: "vendor" })}
              >
                {vendorId ? (
                  <DetailEntityLink href={`${routes.dashboard.vendors}/${vendorId}`}>
                    {vendorName ?? "—"}
                  </DetailEntityLink>
                ) : (
                  vendorName ?? "—"
                )}
              </DetailEditableField>
            ) : (
              <DetailEditableField
                label={t("fields.client")}
                value={clientId != null ? String(clientId) : ""}
                kind="select"
                options={clientOptions}
                selectSearchable
                required
                requiredMessage={t("validation.client")}
                editAriaLabel={tActions("edit")}
                onSave={(next) => patchField({ client: Number(next), contact_type: "client" })}
              >
                {clientId ? (
                  <DetailEntityLink href={`${routes.dashboard.clients}/${clientId}`}>
                    {clientName ?? "—"}
                  </DetailEntityLink>
                ) : (
                  clientName ?? "—"
                )}
              </DetailEditableField>
            ),
        },
        {
          key: "email",
          node: (
            <DetailEditableField
              label={t("fields.email")}
              value={detail.email}
              kind="email"
              required
              requiredMessage={t("validation.email")}
              editAriaLabel={tActions("edit")}
              onSave={(next) => patchField({ email: next })}
            >
              {detail.email}
            </DetailEditableField>
          ),
        },
        {
          key: "phone",
          node: (
            <DetailEditableField
              label={t("fields.phone")}
              value={detail.phone ?? ""}
              kind="tel"
              required
              requiredMessage={t("validation.phoneInvalid")}
              editAriaLabel={tActions("edit")}
              onSave={(next) => patchField({ phone: next })}
            >
              {detail.phone?.trim() ? detail.phone : null}
            </DetailEditableField>
          ),
        },
        {
          key: "status",
          node: (
            <DetailActiveStatusField
              label={t("fields.status")}
              isActive={detail.is_active}
              activeLabel={t("status.active")}
              inactiveLabel={t("status.inactive")}
              editAriaLabel={tActions("edit")}
              onSave={(next) => patchField({ is_active: next })}
            />
          ),
        },
      ]}
    />
  );
}
