export function normalizeTableCellStyle(style: string): string {
  return style
    .split(";")
    .filter(
      (declaration) =>
        !/^\s*(?:padding(?:-[\w-]+)?|vertical-align)\s*:/i.test(declaration),
    )
    .join(";")
    .trim();
}
