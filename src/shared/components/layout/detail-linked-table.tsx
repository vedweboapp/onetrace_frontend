"use client";

import * as React from "react";
import type { ReactNode } from "react";
import { cn } from "@/core/utils/http.util";
import {
  DataTable,
  DataTableBody,
  DataTableHead,
  DataTableRow,
  DataTableScroll,
  DataTableTd,
  DataTableTh,
} from "@/shared/ui";

export type DetailLinkedTableColumn = {
  id: string;
  header: ReactNode;
  narrow?: boolean;
  align?: "left" | "right" | "center";
  /** Tailwind width class applied to `<col>` (e.g. `w-24`). */
  widthClass?: string;
  headerClassName?: string;
  cellClassName?: string;
};

type Props = {
  columns: DetailLinkedTableColumn[];
  children: ReactNode;
  showRowNumbers?: boolean;
  rowNumberHeader?: ReactNode;
  /** Extra classes on the `<table>` (overrides default min-width stretch). */
  tableClassName?: string;
};

const DetailLinkedTableRowNumbersContext = React.createContext(true);

function detailLinkedAlignClass(align: DetailLinkedTableColumn["align"]) {
  if (align === "right") return "text-right";
  if (align === "center") return "text-center";
  return "text-left";
}

export function detailLinkedTableCellClassName(column: Pick<DetailLinkedTableColumn, "align" | "narrow" | "cellClassName">) {
  return cn(
    column.narrow ? "whitespace-nowrap" : "min-w-0",
    detailLinkedAlignClass(column.align),
    column.cellClassName,
  );
}

export function DetailLinkedTable({
  columns,
  children,
  showRowNumbers = true,
  rowNumberHeader = "#",
  tableClassName,
}: Props) {
  return (
    <DetailLinkedTableRowNumbersContext.Provider value={showRowNumbers}>
      <DataTableScroll className="max-h-[min(28rem,50vh)] rounded-lg border border-slate-200 [scrollbar-gutter:auto] dark:border-slate-700">
        <DataTable className={cn("w-full min-w-0 table-fixed", tableClassName)}>
          <colgroup>
            {showRowNumbers ? <col className="w-11" /> : null}
            {columns.map((col) => (
              <col key={col.id} className={col.widthClass ?? (col.narrow ? "w-24" : undefined)} />
            ))}
          </colgroup>
          <DataTableHead>
            <tr>
              {showRowNumbers ? (
                <DataTableTh narrow className="text-center">
                  {rowNumberHeader}
                </DataTableTh>
              ) : null}
              {columns.map((col) => (
                <DataTableTh
                  key={col.id}
                  narrow={col.narrow}
                  className={cn(
                    detailLinkedAlignClass(col.align),
                    // Empty actions headers still need a painted cell edge-to-edge.
                    !col.header ? "w-12 min-w-12" : null,
                    col.headerClassName,
                  )}
                >
                  {col.header || <span className="sr-only">Actions</span>}
                </DataTableTh>
              ))}
            </tr>
          </DataTableHead>
          <DataTableBody>{children}</DataTableBody>
        </DataTable>
      </DataTableScroll>
    </DetailLinkedTableRowNumbersContext.Provider>
  );
}

export function DetailLinkedTableRow({
  index,
  showRowNumber,
  children,
  clickable,
  className,
  onClick,
}: {
  index: number;
  /** Defaults to the parent `DetailLinkedTable` `showRowNumbers` value. */
  showRowNumber?: boolean;
  children: ReactNode;
  clickable?: boolean;
  className?: string;
  onClick?: () => void;
}) {
  const parentShowRowNumbers = React.useContext(DetailLinkedTableRowNumbersContext);
  const show = showRowNumber ?? parentShowRowNumbers;
  return (
    <DataTableRow clickable={clickable} className={className} onClick={onClick}>
      {show ? (
        <DataTableTd narrow className="text-center tabular-nums text-slate-500 dark:text-slate-400">
          {index + 1}
        </DataTableTd>
      ) : null}
      {children}
    </DataTableRow>
  );
}

export { DataTableTd as DetailLinkedTableTd };
