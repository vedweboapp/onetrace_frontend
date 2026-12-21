"use client";

import * as React from "react";
import type { Vendor, VendorTypeRef, VendorTypeValue } from "@/features/vendors/types/vendor.types";
import { getVendorTypeRows } from "@/features/vendors/utils/vendor-nested-fields.util";
import { VendorTypeChipGroup } from "@/features/vendor-types/components/vendor-type-chip";
import {
  CheckmarkSelect,
  LineItemsAddBar,
  LineItemsAddButton,
  LineItemsCard,
  LineItemsCell,
  LineItemsRemoveCell,
  LineItemsRow,
  LineItemsTable,
  type CheckmarkSelectOption,
} from "@/shared/ui";

export type ItemSupplierOption = {
  value: string;
  label: string;
  type?: string;
  typeRows?: VendorTypeRef[];
  email?: string;
  phone?: string;
};

function formatVendorTypes(raw: VendorTypeValue | undefined): string {
  if (!raw) return "";
  const list = Array.isArray(raw) ? raw : [raw];
  const names = list
    .map((entry: unknown) =>
      typeof entry === "string"
        ? entry.trim()
        : typeof entry === "object" && entry !== null && "name" in entry && typeof (entry as { name?: unknown }).name === "string"
          ? (entry as { name: string }).name.trim()
          : "",
    )
    .filter((n): n is string => Boolean(n));
  return names.join(", ");
}

export function vendorToSupplierOption(v: Vendor): ItemSupplierOption {
  const typeRows = getVendorTypeRows(v);
  return {
    value: String(v.id),
    label: v.name,
    type: typeRows.map((t) => t.name).join(", ") || formatVendorTypes(v.vendor_types ?? v.types ?? v.type),
    typeRows,
    email: v.email?.trim() ?? "",
    phone: v.phone?.trim() ?? "",
  };
}

/**
 * Pick a supplier id into the table: replaces the row at `rowIndex` (or the first blank row),
 * otherwise appends. Ids already in the table are ignored so a supplier appears once.
 */
export function pickSupplierIntoRows(prev: string[], rowIndex: number | null, id: string): string[] {
  if (prev.includes(id)) return prev;
  const target = rowIndex ?? prev.indexOf("");
  if (target >= 0 && target < prev.length) {
    return prev.map((v, i) => (i === target ? id : v));
  }
  return [...prev, id];
}

const mutedCell = "truncate text-slate-600 dark:text-slate-400";

export function ItemSuppliersTable({
  value,
  onChange,
  options,
  fallbackLabels,
  disabled,
  title,
  countLabel,
  columnLabel,
  typeColumnLabel,
  emailColumnLabel,
  phoneColumnLabel,
  placeholder,
  addLabel,
  removeLabel,
  quickCreate,
}: {
  /** Supplier ids per row. An empty string is a blank row waiting for a pick. */
  value: string[];
  onChange: (next: string[]) => void;
  options: ItemSupplierOption[];
  fallbackLabels?: Record<string, string>;
  disabled?: boolean;
  title: string;
  countLabel?: string;
  columnLabel: string;
  typeColumnLabel: string;
  emailColumnLabel: string;
  phoneColumnLabel: string;
  placeholder: string;
  addLabel: string;
  removeLabel: string;
  quickCreate?: {
    addAriaLabel?: string;
    addLabel?: string;
    onCreate: (rowIndex: number) => void;
  };
}) {
  const optionById = React.useMemo(
    () => new Map(options.map((o) => [o.value, o])),
    [options],
  );

  const rowOptions = (rowValue: string): CheckmarkSelectOption[] => {
    const selectedElsewhere = new Set(value.filter((v) => v !== rowValue));
    const list = options.filter((o) => o.value === rowValue || !selectedElsewhere.has(o.value));
    if (rowValue && !list.some((o) => o.value === rowValue)) {
      const fallback = fallbackLabels?.[rowValue];
      if (fallback) list.unshift({ value: rowValue, label: fallback });
    }
    return list;
  };

  return (
    <LineItemsCard title={title} count={countLabel}>
      <LineItemsTable
        minWidth="min-w-[40rem]"
        columns={[
          { id: "supplier", header: columnLabel, required: true },
          { id: "type", header: typeColumnLabel, width: "w-[11rem]" },
          { id: "email", header: emailColumnLabel, width: "w-[14rem]" },
          { id: "phone", header: phoneColumnLabel, width: "w-[10rem]" },
        ]}
      >
        {value.map((rowValue, index) => {
          const picked = rowValue ? optionById.get(rowValue) : undefined;
          return (
            <LineItemsRow key={`supplier-row-${index}`}>
              <LineItemsCell>
                <CheckmarkSelect
                  listLabel={columnLabel}
                  buttonAriaLabel={columnLabel}
                  value={rowValue}
                  onChange={(next) => onChange(value.map((v, i) => (i === index ? next : v)))}
                  options={rowOptions(rowValue)}
                  emptyLabel={placeholder}
                  disabled={disabled}
                  portaled
                  searchable
                  size="sm"
                  className="w-full"
                  onAdd={quickCreate ? () => quickCreate.onCreate(index) : undefined}
                  addAriaLabel={quickCreate?.addAriaLabel}
                  addLabel={quickCreate?.addLabel}
                />
              </LineItemsCell>
              <LineItemsCell className={mutedCell}>
                {picked?.typeRows && picked.typeRows.length > 0 ? (
                  <VendorTypeChipGroup rows={picked.typeRows} maxVisible={2} />
                ) : (
                  picked?.type || "—"
                )}
              </LineItemsCell>
              <LineItemsCell className={mutedCell}>
                {picked?.email || "—"}
              </LineItemsCell>
              <LineItemsCell className={mutedCell}>
                {picked?.phone || "—"}
              </LineItemsCell>
              <LineItemsRemoveCell
                label={removeLabel}
                disabled={disabled}
                onRemove={() => onChange(value.filter((_, i) => i !== index))}
              />
            </LineItemsRow>
          );
        })}
      </LineItemsTable>
      <LineItemsAddBar>
        <LineItemsAddButton disabled={disabled} onClick={() => onChange([...value, ""])}>
          {addLabel}
        </LineItemsAddButton>
      </LineItemsAddBar>
    </LineItemsCard>
  );
}
