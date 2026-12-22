"use client";

import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Controller,
  useFieldArray,
  useWatch,
  type ArrayPath,
  type Control,
  type FieldErrors,
  type FieldValues,
  type Path,
  type UseFormClearErrors,
  type UseFormRegister,
  type UseFormSetValue,
} from "react-hook-form";
import { AddressPlaceAutocomplete } from "@/shared/components/maps/address-place-autocomplete";
import {
  emptyEntityAddressFormRow,
  entityAddressTypeOptions,
  type EntityAddressFormRow,
} from "@/shared/form/entity-address-form.util";
import { FIELD_MAX_LENGTH } from "@/shared/form/field-max-length.util";
import { sanitizeDigitsInput } from "@/shared/form/field-input.util";
import type { PlaceSuggestion } from "@/shared/types/place-suggestion.types";
import { applyPlaceSuggestionToForm, buildAddressSearchContext } from "@/shared/utils/address-place-form.util";
import {
  AppButton,
  CascadingLocationFields,
  CheckmarkSelect,
  FieldErrorText,
  FieldGroup,
  FormFieldRow,
  surfaceInputClassName,
} from "@/shared/ui";
import { cn } from "@/core/utils/http.util";

export type EntityAddressesFieldsLabels = {
  sectionTitle: string;
  add: string;
  remove: string;
  rowLabel: (index: number) => string;
  addressType: string;
  addressLine1: string;
  addressLine2: string;
  country: string;
  state: string;
  city: string;
  pincode: string;
  countryPlaceholder: string;
  statePlaceholder: string;
  cityPlaceholder: string;
  addressTypeBilling: string;
  addressTypeShipping: string;
  addressTypeOther: string;
};

type Props<T extends FieldValues> = {
  control: Control<T>;
  register: UseFormRegister<T>;
  setValue: UseFormSetValue<T>;
  clearErrors?: UseFormClearErrors<T>;
  errors: FieldErrors<T>;
  labels: EntityAddressesFieldsLabels;
  disabled?: boolean;
  idPrefix?: string;
  /** When true, include hidden lat/lon fields (vendors / maps). Default true. */
  includeGeo?: boolean;
};

function applyPlaceToRow<T extends FieldValues>(
  setValue: UseFormSetValue<T>,
  index: number,
  place: PlaceSuggestion,
  withCoordinates: boolean,
  line: "1" | "2" = "1",
) {
  applyPlaceSuggestionToForm(setValue, place, {
    line,
    withCoordinates,
    fieldPrefix: `addresses.${index}`,
  });
}

export function EntityAddressesFields<T extends FieldValues>({
  control,
  register,
  setValue,
  clearErrors,
  errors,
  labels,
  disabled,
  idPrefix = "entity-address",
  includeGeo = true,
}: Props<T>) {
  const { fields, append, remove } = useFieldArray({
    control,
    name: "addresses" as ArrayPath<T>,
  });
  const watched = (useWatch({ control, name: "addresses" as Path<T> }) as EntityAddressFormRow[] | undefined) ?? [];

  const typeOptions = React.useMemo(
    () =>
      entityAddressTypeOptions((key) => {
        if (key === "addressType.billing") return labels.addressTypeBilling;
        if (key === "addressType.shipping") return labels.addressTypeShipping;
        return labels.addressTypeOther;
      }),
    [labels.addressTypeBilling, labels.addressTypeOther, labels.addressTypeShipping],
  );

  /** Nested address fields need explicit validate/clear — zodResolver can leave sticky array errors. */
  const setAddressTextField = React.useCallback(
    (name: Path<T>, value: string) => {
      setValue(name, value as never, {
        shouldDirty: true,
        shouldTouch: true,
        shouldValidate: true,
      });
      if (value.trim()) {
        clearErrors?.(name);
      }
    },
    [clearErrors, setValue],
  );

  const addressErrors = errors.addresses as FieldErrors<EntityAddressFormRow>[] | undefined;
  const addressesRootError = (errors.addresses as { message?: string } | undefined)?.message;

  return (
    <section className="w-full space-y-6 border-t border-slate-200/90 pt-6 dark:border-slate-700/80">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[length:var(--dash-body-size,0.875rem)] font-semibold text-slate-900 dark:text-slate-100">
          {labels.sectionTitle}
        </h3>
        <AppButton
          type="button"
          variant="secondary"
          size="sm"
          disabled={disabled}
          onClick={() =>
            append(
              emptyEntityAddressFormRow({
                address_type: "other",
                is_primary: fields.length === 0,
              }) as never,
            )
          }
        >
          <Plus className="size-4" aria-hidden />
          {labels.add}
        </AppButton>
      </div>

      {fields.map((field, index) => {
        const row = watched[index];
        const rowErrors = addressErrors?.[index];
        const countryIso = row?.country_iso ?? "";
        const searchContext = buildAddressSearchContext({
          countryIso,
          stateIso: row?.state_iso ?? "",
          city: row?.city ?? "",
          pincode: row?.pincode ?? "",
        });
        const rowIdPrefix = `${idPrefix}-${index}`;

        return (
          <div
            key={field.id}
            className="w-full space-y-5 border-b border-slate-100 pb-6 last:border-b-0 last:pb-0 dark:border-slate-800"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {labels.rowLabel(index + 1)}
              </span>
              {fields.length > 1 ? (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => remove(index)}
                  aria-label={labels.remove}
                  title={labels.remove}
                  className="inline-flex size-8 items-center justify-center rounded-md text-red-500 transition hover:bg-red-50 hover:text-red-600 disabled:pointer-events-none disabled:opacity-50 dark:text-red-400 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                >
                  <Trash2 className="size-4" aria-hidden />
                </button>
              ) : null}
            </div>

            <FormFieldRow cols="2">
              <Controller
                control={control}
                name={`addresses.${index}.address_type` as Path<T>}
                render={({ field: f }) => (
                  <FieldGroup label={labels.addressType} htmlFor={`${rowIdPrefix}-type`} required>
                    <CheckmarkSelect
                      id={`${rowIdPrefix}-type`}
                      listLabel={labels.addressType}
                      options={typeOptions}
                      value={String(f.value ?? "billing")}
                      onChange={f.onChange}
                      disabled={disabled}
                      emptyLabel={labels.addressType}
                      className="w-full"
                      invalid={Boolean(rowErrors?.address_type)}
                    />
                    {rowErrors?.address_type ? (
                      <FieldErrorText>{String(rowErrors.address_type.message ?? "")}</FieldErrorText>
                    ) : null}
                  </FieldGroup>
                )}
              />

              <Controller
                control={control}
                name={`addresses.${index}.address_line_1` as Path<T>}
                render={({ field: f }) => (
                  <FieldGroup label={labels.addressLine1} htmlFor={`${rowIdPrefix}-line1`} required>
                    <AddressPlaceAutocomplete
                      id={`${rowIdPrefix}-line1`}
                      value={String(f.value ?? "")}
                      onChange={(next) => {
                        f.onChange(next);
                        setAddressTextField(`addresses.${index}.address_line_1` as Path<T>, next);
                      }}
                      onBlur={f.onBlur}
                      countryIso={countryIso}
                      contextCity={searchContext.city}
                      contextState={searchContext.state}
                      contextCountry={searchContext.country}
                      contextPincode={searchContext.pincode}
                      disabled={disabled}
                      invalid={Boolean(rowErrors?.address_line_1)}
                      error={
                        rowErrors?.address_line_1
                          ? String(rowErrors.address_line_1.message ?? "")
                          : undefined
                      }
                      onSelectPlace={(place) => {
                        applyPlaceToRow(setValue, index, place, includeGeo, "1");
                        clearErrors?.(
                          [
                            `addresses.${index}.address_line_1`,
                            `addresses.${index}.pincode`,
                            `addresses.${index}.city`,
                            `addresses.${index}.state_iso`,
                            `addresses.${index}.country_iso`,
                          ] as Path<T>[],
                        );
                      }}
                      maxLength={FIELD_MAX_LENGTH.ADDRESS_LINE}
                    />
                  </FieldGroup>
                )}
              />
            </FormFieldRow>

            <CascadingLocationFields
              control={control}
              setValue={setValue}
              countryIsoName={`addresses.${index}.country_iso` as Path<T>}
              stateIsoName={`addresses.${index}.state_iso` as Path<T>}
              cityName={`addresses.${index}.city` as Path<T>}
              disabled={disabled}
              rowClassName="mt-4"
              labels={{
                country: labels.country,
                state: labels.state,
                city: labels.city,
              }}
              placeholders={{
                country: labels.countryPlaceholder,
                state: labels.statePlaceholder,
                city: labels.cityPlaceholder,
              }}
              errors={{
                country: rowErrors?.country_iso?.message as string | undefined,
                state: rowErrors?.state_iso?.message as string | undefined,
                city: rowErrors?.city?.message as string | undefined,
              }}
              leadingSlot={
                <Controller
                  control={control}
                  name={`addresses.${index}.address_line_2` as Path<T>}
                  render={({ field: f }) => (
                    <FieldGroup label={labels.addressLine2} htmlFor={`${rowIdPrefix}-line2`}>
                      <AddressPlaceAutocomplete
                        id={`${rowIdPrefix}-line2`}
                        value={String(f.value ?? "")}
                        onChange={(next) => {
                          f.onChange(next);
                          setAddressTextField(`addresses.${index}.address_line_2` as Path<T>, next);
                        }}
                        onBlur={f.onBlur}
                        countryIso={countryIso}
                        contextCity={searchContext.city}
                        contextState={searchContext.state}
                        contextCountry={searchContext.country}
                        contextPincode={searchContext.pincode}
                        disabled={disabled}
                        onSelectPlace={(place) => {
                          applyPlaceToRow(setValue, index, place, includeGeo, "2");
                          clearErrors?.(
                            [
                              `addresses.${index}.address_line_2`,
                              `addresses.${index}.pincode`,
                              `addresses.${index}.city`,
                              `addresses.${index}.state_iso`,
                              `addresses.${index}.country_iso`,
                            ] as Path<T>[],
                          );
                        }}
                        maxLength={FIELD_MAX_LENGTH.ADDRESS_LINE}
                      />
                    </FieldGroup>
                  )}
                />
              }
              trailingSlot={
                <FieldGroup label={labels.pincode} htmlFor={`${rowIdPrefix}-pincode`} required>
                  <Controller
                    control={control}
                    name={`addresses.${index}.pincode` as Path<T>}
                    render={({ field: f }) => (
                      <input
                        id={`${rowIdPrefix}-pincode`}
                        autoComplete="postal-code"
                        maxLength={FIELD_MAX_LENGTH.PINCODE}
                        value={String(f.value ?? "")}
                        onChange={(e) => {
                          const next = sanitizeDigitsInput(e.target.value, FIELD_MAX_LENGTH.PINCODE);
                          f.onChange(next);
                          setAddressTextField(`addresses.${index}.pincode` as Path<T>, next);
                        }}
                        onBlur={f.onBlur}
                        disabled={disabled}
                        aria-invalid={rowErrors?.pincode ? true : undefined}
                        className={cn(
                          surfaceInputClassName,
                          rowErrors?.pincode && "border-red-500 focus:border-red-500 focus:ring-red-500/20",
                        )}
                      />
                    )}
                  />
                  {rowErrors?.pincode ? (
                    <FieldErrorText>{String(rowErrors.pincode.message ?? "")}</FieldErrorText>
                  ) : null}
                </FieldGroup>
              }
            />

            <input
              type="hidden"
              {...register(`addresses.${index}.id` as Path<T>, {
                setValueAs: (value) => {
                  if (value === "" || value == null) return undefined;
                  const parsed = typeof value === "number" ? value : Number(value);
                  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
                },
              })}
            />
            {includeGeo ? (
              <>
                <input type="hidden" {...register(`addresses.${index}.latitude` as Path<T>)} />
                <input type="hidden" {...register(`addresses.${index}.longitude` as Path<T>)} />
              </>
            ) : null}
          </div>
        );
      })}
      {addressesRootError ? <FieldErrorText>{addressesRootError}</FieldErrorText> : null}
    </section>
  );
}
