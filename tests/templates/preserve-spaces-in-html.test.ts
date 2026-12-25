import { describe, expect, it } from "vitest";
import { normalizeTableCellStyle } from "../../src/shared/templates/components/builder/table-cell-styles";
import {
  readTemplatePageRepeatFlags,
  serializeTemplateHtml,
  shouldMoveEnterToNextPage,
  stripTemplatePageContentWrapper,
} from "../../src/shared/templates/components/builder/document-configuration";

describe("shouldMoveEnterToNextPage", () => {
  const pageLayout = {
    editorTop: 0,
    pageHeight: 1000,
    pageGap: 28,
    lineHeight: 40,
    marginBottom: 80,
    contentMarginBottom: 20,
    footerHeight: 10,
  };

  it("moves Enter to a new page when the next line reaches the reserved bottom area", () => {
    expect(
      shouldMoveEnterToNextPage({
        ...pageLayout,
        caretBottom: 850,
      }),
    ).toBe(true);
  });

  it("keeps Enter on the current page when there is room and ignores the page gap", () => {
    expect(
      shouldMoveEnterToNextPage({
        ...pageLayout,
        caretBottom: 849,
      }),
    ).toBe(false);
    expect(
      shouldMoveEnterToNextPage({
        ...pageLayout,
        caretBottom: pageLayout.pageHeight + 10,
      }),
    ).toBe(false);
  });

  it("applies the same bottom boundary to later pages", () => {
    expect(
      shouldMoveEnterToNextPage({
        ...pageLayout,
        caretBottom: pageLayout.pageHeight + pageLayout.pageGap + 850,
      }),
    ).toBe(true);
  });
});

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

  describe("serializeTemplateHtml", () => {
    it("adds a top-level page content wrapper with the document properties", () => {
      const html = serializeTemplateHtml("<p>Hello</p>", {
        preset: "A4",
        pageWidth: 794,
        pageHeight: 1123,
        backgroundColor: "#fffaf0",
      });

      expect(html).toBe(
        '<div class="template-page-content" can-repeat="" style="width: 794px; max-width: 100%; min-height: 1123px; height: auto; padding: 58px 64px 84px 64px; background-color: #fffaf0; box-sizing: border-box; break-after: auto; page-break-after: auto;"><p>Hello</p></div>',
      );
    });

    it("replaces an existing page wrapper instead of nesting another one", () => {
      const html = serializeTemplateHtml(
        '<div class="template-page-content" style="width: 794px; height: 1123px;"><p>Hello</p></div>',
        {
          preset: "A5",
          pageWidth: 559,
          pageHeight: 794,
          backgroundColor: "#ffffff",
        },
      );

      expect(html).toBe(
        '<div class="template-page-content" can-repeat="" style="width: 559px; max-width: 100%; min-height: 794px; height: auto; padding: 58px 64px 84px 64px; background-color: #ffffff; box-sizing: border-box; break-after: auto; page-break-after: auto;"><p>Hello</p></div>',
      );
    });

    it("keeps content grouped in separate page wrappers", () => {
      const html = serializeTemplateHtml(
        '<div class="template-page-content"><p>First</p></div><div class="template-page-content"><p>Second</p></div>',
        {
          preset: "A4",
          pageWidth: 794,
          pageHeight: 1123,
          backgroundColor: "#ffffff",
        },
      );

      expect(html.match(/class="template-page-content"/g)).toHaveLength(2);
      expect(html.match(/\bcan-repeat=/g)).toHaveLength(2);
      expect(html.match(/class="rm-pagination-gap"/g)).toHaveLength(1);
      expect(html).toContain(
        'style="display: block; width: 794px; max-width: 100%; height: 28px; box-sizing: border-box; background-color: #e2e8f0; border-top: 1px solid #cbd5e1; border-bottom: 1px solid #cbd5e1; box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.06);"',
      );
      expect(html).toContain(
        'box-sizing: border-box; break-after: page; page-break-after: always;"><p>First</p></div>',
      );
      expect(html).toContain(
        'box-sizing: border-box; break-after: auto; page-break-after: auto;"><p>Second</p></div>',
      );
    });

    it("preserves a disabled repeat flag when normalizing page wrappers", () => {
      const html = serializeTemplateHtml(
        '<div class="template-page-content" can-repeat=""><p>First</p></div><div class="template-page-content" can-repeat="false"><p>Second</p></div>',
        {
          preset: "A4",
          pageWidth: 794,
          pageHeight: 1123,
          backgroundColor: "#ffffff",
        },
      );

      expect(readTemplatePageRepeatFlags(html)).toEqual([true, false]);
      expect(html).toContain(
        'class="template-page-content" can-repeat="false"',
      );
    });
  });

  it("removes only the page wrapper and keeps nested div content intact", () => {
    expect(
      stripTemplatePageContentWrapper(
        '<div class="template-page-content"><div class="inner"><p>Hello</p></div></div>',
      ),
    ).toBe('<div class="inner"><p>Hello</p></div>');
  });

  it("flattens separate page wrappers when loading content into the editor", () => {
    expect(
      stripTemplatePageContentWrapper(
        '<div class="template-page-content"><p>First</p></div><div class="rm-pagination-gap" style="height: 28px;"></div><div class="template-page-content"><p>Second</p></div>',
      ),
    ).toBe("<p>First</p><p>Second</p>");
  });
});
