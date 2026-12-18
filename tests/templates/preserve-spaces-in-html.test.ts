import { describe, expect, it } from "vitest";
import { normalizeTableCellStyle } from "../../src/shared/templates/components/builder/table-cell-styles";

describe("normalizeTableCellStyle", () => {
  it("removes cell padding and vertical centering from inline styles", () => {
    const style =
      "border: 1px solid rgb(203, 213, 225); padding: 6px 8px; vertical-align: middle; box-sizing: border-box; padding-left: 4px; width: 106px;";

    const normalized = normalizeTableCellStyle(style);

    expect(normalized).not.toMatch(/padding(?:-[\w-]+)?\s*:/i);
    expect(normalized).not.toMatch(/vertical-align\s*:/i);
    expect(normalized).toContain("border: 1px solid rgb(203, 213, 225)");
    expect(normalized).toContain("width: 106px");
  });
});
