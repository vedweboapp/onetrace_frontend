"use client";

import { Plus, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import type { UserFormValues } from "@/features/users/schemas/user-form-schema";
import { emptyUserEmergencyContactFormRow } from "@/features/users/utils/user-emergency-contact.util";
import {
  AppButton,
  FieldGroup,
  FormFieldRow,
  SurfacePhoneField,
  SurfaceTextField,
} from "@/shared/ui";

type Props = {
  control: Control<UserFormValues>;
  register: UseFormRegister<UserFormValues>;
  errors: FieldErrors<UserFormValues>;
  disabled?: boolean;
  phoneCountry?: string;
};

export function UserEmergencyContactsFields({
  control,
  register,
  errors,
  disabled,
  phoneCountry,
}: Props) {
  const t = useTranslations("Dashboard.users");
  const { fields, append, remove } = useFieldArray({
    control,
    name: "emergency_contacts",
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          {t("fields.emergencyContacts")}
        </h3>
        <AppButton
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled}
          className="gap-1.5"
          onClick={() => append(emptyUserEmergencyContactFormRow())}
        >
          <Plus className="size-3.5" />
          {t("emergencyContacts.add")}
        </AppButton>
      </div>

      <div className="space-y-4">
        {fields.map((field, index) => (
          <div
            key={field.id}
            className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-medium text-slate-800 dark:text-slate-100">
                {t("emergencyContacts.rowLabel", { number: index + 1 })}
              </p>
              {fields.length > 1 ? (
                <AppButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  className="gap-1.5 text-slate-500 hover:text-red-600"
                  onClick={() => remove(index)}
                >
                  <Trash2 className="size-3.5" />
                  {t("emergencyContacts.remove")}
                </AppButton>
              ) : null}
            </div>

            <FormFieldRow cols="2" from="md">
              <SurfaceTextField
                register={register}
                name={`emergency_contacts.${index}.emergency_contact_name`}
                id={`user-emergency-name-${index}`}
                label={t("fields.emergencyContactName")}
                kind="name"
                disabled={disabled}
                error={errors.emergency_contacts?.[index]?.emergency_contact_name?.message}
              />
              <SurfaceTextField
                register={register}
                name={`emergency_contacts.${index}.emergency_contact_relationship`}
                id={`user-emergency-relationship-${index}`}
                label={t("fields.emergencyContactRelationship")}
                disabled={disabled}
                error={errors.emergency_contacts?.[index]?.emergency_contact_relationship?.message}
              />
            </FormFieldRow>

            <FormFieldRow cols="2" from="md">
              <FieldGroup
                label={t("fields.emergencyContactMobilePhone")}
                htmlFor={`user-emergency-mobile-${index}`}
              >
                <SurfacePhoneField
                  control={control}
                  name={`emergency_contacts.${index}.emergency_contact_mobile_phone`}
                  id={`user-emergency-mobile-${index}`}
                  label=""
                  disabled={disabled}
                  countryIso={phoneCountry}
                />
              </FieldGroup>
              <FieldGroup
                label={t("fields.emergencyContactWorkPhone")}
                htmlFor={`user-emergency-work-${index}`}
              >
                <SurfacePhoneField
                  control={control}
                  name={`emergency_contacts.${index}.emergency_contact_work_phone`}
                  id={`user-emergency-work-${index}`}
                  label=""
                  disabled={disabled}
                  countryIso={phoneCountry}
                />
              </FieldGroup>
            </FormFieldRow>

            <FormFieldRow cols="2" from="md">
              <FieldGroup
                label={t("fields.emergencyContactAltPhone")}
                htmlFor={`user-emergency-alt-${index}`}
              >
                <SurfacePhoneField
                  control={control}
                  name={`emergency_contacts.${index}.emergency_contact_alt_phone`}
                  id={`user-emergency-alt-${index}`}
                  label=""
                  disabled={disabled}
                  countryIso={phoneCountry}
                />
              </FieldGroup>
              <SurfaceTextField
                register={register}
                name={`emergency_contacts.${index}.emergency_contact_address`}
                id={`user-emergency-address-${index}`}
                label={t("fields.emergencyContactAddress")}
                disabled={disabled}
                error={errors.emergency_contacts?.[index]?.emergency_contact_address?.message}
              />
            </FormFieldRow>
          </div>
        ))}
      </div>
    </div>
  );
}
