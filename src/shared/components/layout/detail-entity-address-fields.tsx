"use client";

import * as React from "react";
import type { EntityAddress, EntityAddressPayload } from "@/shared/types/entity-address.types";
import {
  mapEntityAddressApiToFormRow,
  mapEntityAddressFormRowToPayload,
  normalizePrimaryEntityAddresses,
  type EntityAddressFormRow,
} from "@/shared/form/entity-address-form.util";
import { normalizeEntityAddressType } from "@/shared/types/entity-address.types";
import type { CheckmarkSelectOption } from "@/shared/ui/checkmark-select";
import { DetailEditableField } from "@/shared/components/layout/detail-editable-field";
import {
  DetailAddressLine1EditableField,
  DetailAddressLineEditableField,
} from "@/shared/components/layout/detail-address-line-field";
import { DetailAddressLocationFields } from "@/shared/components/layout/detail-address-location-fields";
import { DetailMetricsGrid, DetailFieldSpanFull } from "@/shared/components/layout/detail-metric-card";
import { cn } from "@/core/utils/http.util";

export type DetailEntityAddressFieldLabels = {
  addressType: React.ReactNode;
  addressLine1: React.ReactNode;
  addressLine2: React.ReactNode;
  pincode: React.ReactNode;
  country: React.ReactNode;
  state: React.ReactNode;
  city: React.ReactNode;
};

export type DetailEntityAddressRequiredMessages = {
  addressType?: string;
  addressLine1?: string;
  pincode?: string;
  country?: string;
  state?: string;
  city?: string;
};

type Props = {
  address: EntityAddress;
  labels: DetailEntityAddressFieldLabels;
  addressTypeValue: React.ReactNode;
  addressTypeOptions: CheckmarkSelectOption[];
  editAriaLabel: string;
  line2Empty?: React.ReactNode;
  requiredMessages?: DetailEntityAddressRequiredMessages;
  onSaveAddresses: (addresses: EntityAddressPayload[]) => Promise<void>;
  allAddresses: EntityAddress[];
  addressIndex: number;
  blockHeading?: React.ReactNode;
  /** Adds a divider above this address (Address 2, 3, …). */
  separated?: boolean;
  /** When 2-col field grid kicks in (default `xl` for detail pages with a side column). */
  gridFrom?: "sm" | "md" | "lg" | "xl";
};

function DetailEntityAddressLine1Field({
  address,
  label,
  editAriaLabel,
  required,
  requiredMessage,
  onSave,
  className,
}: {
  address: EntityAddress;
  label: React.ReactNode;
  editAriaLabel: string;
  required?: boolean;
  requiredMessage?: string;
  onSave: (updater: (row: EntityAddressFormRow) => EntityAddressFormRow) => Promise<void>;
  className?: string;
}) {
  return (
    <DetailAddressLine1EditableField
      fieldId={String(address.id ?? "new")}
      label={label}
      addressLine1={address.address_line_1}
      country={address.country}
      state={address.state}
      city={address.city}
      pincode={address.pincode}
      editAriaLabel={editAriaLabel}
      required={required}
      requiredMessage={requiredMessage}
      className={className}
      onSaveLine={(next) => onSave((r) => ({ ...r, address_line_1: next }))}
      onSavePlace={(place) =>
        onSave((r) => ({
          ...r,
          address_line_1: place.line1,
          address_line_2: place.line2,
          country_iso: place.countryIso,
          state_iso: place.stateIso,
          city: place.city,
          pincode: place.pincode,
          latitude: Number.isFinite(place.lat) ? String(place.lat) : "",
          longitude: Number.isFinite(place.lon) ? String(place.lon) : "",
        }))
      }
    >
      {address.address_line_1?.trim() ? address.address_line_1 : null}
    </DetailAddressLine1EditableField>
  );
}

/**
 * One address in a detail section — 2-column Zoho-style rows:
 * type | line 1, line 2 (single column), country | state, city | pincode.
 */
export function DetailEntityAddressFields({
  address,
  labels,
  addressTypeValue,
  addressTypeOptions,
  editAriaLabel,
  line2Empty = "—",
  requiredMessages,
  onSaveAddresses,
  allAddresses,
  addressIndex,
  blockHeading,
  separated = false,
  gridFrom = "xl",
}: Props) {
  async function patchRow(updater: (row: EntityAddressFormRow) => EntityAddressFormRow) {
    const rows = allAddresses.map(mapEntityAddressApiToFormRow);
    const current = rows[addressIndex];
    if (!current) return;
    rows[addressIndex] = updater(current);
    const payloads = normalizePrimaryEntityAddresses(rows).map(mapEntityAddressFormRowToPayload);
    await onSaveAddresses(payloads);
  }

  return (
    <div
      className={cn(
        "min-w-0",
        separated && "border-t border-slate-200/90 pt-4 dark:border-slate-800",
      )}
    >
      {blockHeading ? (
        <div className="mb-1 flex min-w-0 flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-[0.06em] text-slate-400 dark:text-slate-500">{blockHeading}</span>
        </div>
      ) : null}

      <DetailMetricsGrid from={gridFrom} className="!gap-y-0">
        <DetailEditableField
          label={labels.addressType}
          value={address.address_type ?? "other"}
          kind="select"
          options={addressTypeOptions}
          editAriaLabel={editAriaLabel}
          required={Boolean(requiredMessages?.addressType)}
          requiredMessage={requiredMessages?.addressType}
          onSave={(next) =>
            patchRow((r) => ({
              ...r,
              address_type: normalizeEntityAddressType(next),
            }))
          }
        >
          {addressTypeValue || "—"}
        </DetailEditableField>

        <DetailEntityAddressLine1Field
          address={address}
          label={labels.addressLine1}
          editAriaLabel={editAriaLabel}
          required={Boolean(requiredMessages?.addressLine1)}
          requiredMessage={requiredMessages?.addressLine1}
          onSave={patchRow}
        />

        <DetailAddressLineEditableField
          fieldId={`${String(address.id ?? "new")}-line2`}
          line="2"
          label={labels.addressLine2}
          addressLine={address.address_line_2}
          country={address.country}
          state={address.state}
          city={address.city}
          pincode={address.pincode}
          editAriaLabel={editAriaLabel}
          empty={line2Empty}
          onSaveLine={(next) => patchRow((r) => ({ ...r, address_line_2: next }))}
          onSavePlace={(place) =>
            patchRow((r) => ({
              ...r,
              address_line_2:
                place.line1?.trim() || place.label?.trim() || place.line2?.trim() || "",
              country_iso: place.countryIso,
              state_iso: place.stateIso,
              city: place.city,
              pincode: place.pincode,
              latitude: Number.isFinite(place.lat) ? String(place.lat) : r.latitude,
              longitude: Number.isFinite(place.lon) ? String(place.lon) : r.longitude,
            }))
          }
        >
          {address.address_line_2?.trim() ? address.address_line_2 : null}
        </DetailAddressLineEditableField>

        <DetailAddressLocationFields
          country={address.country}
          state={address.state}
          city={address.city}
          labels={{
            country: labels.country,
            state: labels.state,
            city: labels.city,
          }}
          editAriaLabel={editAriaLabel}
          requiredMessages={{
            country: requiredMessages?.country,
            state: requiredMessages?.state,
            city: requiredMessages?.city,
          }}
          onSaveCountry={async (countryIso) => {
            await patchRow((r) => ({
              ...r,
              country_iso: countryIso,
              state_iso: "",
              city: "",
            }));
          }}
          onSaveState={async (stateIso) => {
            await patchRow((r) => ({
              ...r,
              state_iso: stateIso,
              city: "",
            }));
          }}
          onSaveCity={async (cityName) => {
            await patchRow((r) => ({ ...r, city: cityName }));
          }}
        />

        <DetailFieldSpanFull>
          <DetailEditableField
            label={labels.pincode}
            value={address.pincode ?? ""}
            kind="text"
            editAriaLabel={editAriaLabel}
            required={Boolean(requiredMessages?.pincode)}
            requiredMessage={requiredMessages?.pincode}
            onSave={(next) => patchRow((r) => ({ ...r, pincode: next }))}
          >
            {address.pincode?.trim() ? address.pincode : null}
          </DetailEditableField>
        </DetailFieldSpanFull>
      </DetailMetricsGrid>
    </div>
  );
}
