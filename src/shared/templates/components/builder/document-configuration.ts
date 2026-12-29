export type DocumentPreset =
  | "A3"
  | "A4"
  | "A5"
  | "B4"
  | "B5"
  | "LETTER"
  | "LEGAL"
  | "TABLOID"
  | "CUSTOM";

export interface DocumentConfiguration {
  preset: DocumentPreset;
  pageWidth: number;
  pageHeight: number;
  backgroundColor: string;
}

export interface PageConfigurationPayload {
  preset: string;
  width: number;
  height: number;
  background_color: string;
}

export const DOCUMENT_PRESETS: Record<
  Exclude<DocumentPreset, "CUSTOM">,
  { label: string; pageWidth: number; pageHeight: number }
> = {
  A3: {
    label: "A3",
    pageWidth: millimetersToPixels(297),
    pageHeight: millimetersToPixels(420),
  },
  A4: {
    label: "A4",
    pageWidth: millimetersToPixels(210),
    pageHeight: millimetersToPixels(297),
  },
  A5: {
    label: "A5",
    pageWidth: millimetersToPixels(148),
    pageHeight: millimetersToPixels(210),
  },
  B4: {
    label: "B4",
    pageWidth: millimetersToPixels(250),
    pageHeight: millimetersToPixels(353),
  },
  B5: {
    label: "B5",
    pageWidth: millimetersToPixels(176),
    pageHeight: millimetersToPixels(250),
  },
  LETTER: {
    label: "US Letter",
    pageWidth: millimetersToPixels(215.9),
    pageHeight: millimetersToPixels(279.4),
  },
  LEGAL: {
    label: "US Legal",
    pageWidth: millimetersToPixels(215.9),
    pageHeight: millimetersToPixels(355.6),
  },
  TABLOID: {
    label: "Tabloid",
    pageWidth: millimetersToPixels(279.4),
    pageHeight: millimetersToPixels(431.8),
  },
};

export const DEFAULT_DOCUMENT_CONFIGURATION: DocumentConfiguration = {
  preset: "A4",
  pageWidth: DOCUMENT_PRESETS.A4.pageWidth,
  pageHeight: DOCUMENT_PRESETS.A4.pageHeight,
  backgroundColor: "#ffffff",
};

export const TEMPLATE_PAGE_LAYOUT = {
  marginTop: 48,
  marginBottom: 48,
  marginLeft: 64,
  marginRight: 64,
  contentMarginTop: 10,
  contentMarginBottom: 36,
} as const;
export const TEMPLATE_PAGE_GAP = 28;

export function shouldMoveEnterToNextPage({
  caretBottom,
  editorTop,
  pageHeight,
  pageGap,
  lineHeight,
  marginBottom,
  contentMarginBottom,
  footerHeight,
}: {
  caretBottom: number;
  editorTop: number;
  pageHeight: number;
  pageGap: number;
  lineHeight: number;
  marginBottom: number;
  contentMarginBottom: number;
  footerHeight: number;
}): boolean {
  const pageStride = pageHeight + pageGap;
  const pageOffset =
    (((caretBottom - editorTop) % pageStride) + pageStride) % pageStride;
  if (pageOffset >= pageHeight) return false;

  const contentBottom =
    pageHeight - marginBottom - contentMarginBottom - footerHeight;
  return pageOffset + lineHeight >= contentBottom;
}

const DOCUMENT_CONFIGURATION_MARKER =
  /<!--\s*template-document-config:v1\s+([\s\S]*?)\s*-->/i;
const DOCUMENT_CONFIGURATION_MARKER_GLOBAL =
  /<!--\s*template-document-config:v1\s+[\s\S]*?\s*-->/gi;

function isDocumentPreset(value: unknown): value is DocumentPreset {
  return (
    value === "A3" ||
    value === "A4" ||
    value === "A5" ||
    value === "B4" ||
    value === "B5" ||
    value === "LETTER" ||
    value === "LEGAL" ||
    value === "TABLOID" ||
    value === "CUSTOM"
  );
}

export function stripDocumentConfiguration(html: string): string {
  return html.replace(DOCUMENT_CONFIGURATION_MARKER_GLOBAL, "");
}

function parseConfigurationObject(value: unknown): DocumentConfiguration | null {
  try {
    const parsed = typeof value === "string" ? JSON.parse(value) : value;
    if (!parsed || typeof parsed !== "object") return null;

    const config = parsed as Record<string, unknown>;
    const presetValue = typeof config.preset === "string" ? config.preset.toUpperCase() : "";
    const preset = isDocumentPreset(presetValue) ? presetValue : "CUSTOM";
    const presetDimensions =
      preset === "CUSTOM" ? DEFAULT_DOCUMENT_CONFIGURATION : DOCUMENT_PRESETS[preset];
    const pageWidth = Number(config.width ?? config.page_width ?? config.pageWidth);
    const pageHeight = Number(config.height ?? config.page_height ?? config.pageHeight);
    const backgroundColor =
      config.background_color ?? config.backgroundColor;
    const hasValidWidth =
      Number.isFinite(pageWidth) && pageWidth >= 100 && pageWidth <= 10000;
    const hasValidHeight =
      Number.isFinite(pageHeight) && pageHeight >= 100 && pageHeight <= 10000;

    if (
      !hasValidWidth ||
      !hasValidHeight ||
      (backgroundColor !== undefined &&
        (typeof backgroundColor !== "string" || !/^#[0-9a-f]{6}$/i.test(backgroundColor)))
    ) {
      if (preset === "CUSTOM") return null;
    }

    return {
      preset,
      pageWidth: hasValidWidth ? pageWidth : presetDimensions.pageWidth,
      pageHeight: hasValidHeight ? pageHeight : presetDimensions.pageHeight,
      backgroundColor:
        typeof backgroundColor === "string" && /^#[0-9a-f]{6}$/i.test(backgroundColor)
          ? backgroundColor
          : DEFAULT_DOCUMENT_CONFIGURATION.backgroundColor,
    };
  } catch {
    return null;
  }
}

export function readDocumentConfiguration(
  pageConfig: unknown,
  legacyContent = "",
): DocumentConfiguration {
  const fromPayload = parseConfigurationObject(pageConfig);
  if (fromPayload) return fromPayload;

  const marker = legacyContent.match(DOCUMENT_CONFIGURATION_MARKER);
  if (marker) {
    const fromLegacyContent = parseConfigurationObject(marker[1]);
    if (fromLegacyContent) return fromLegacyContent;
  }

  return DEFAULT_DOCUMENT_CONFIGURATION;
}

export function toPageConfigurationPayload(
  configuration: DocumentConfiguration,
): PageConfigurationPayload {
  return {
    preset: configuration.preset,
    width: configuration.pageWidth,
    height: configuration.pageHeight,
    background_color: configuration.backgroundColor,
  };
}

export function serializeTemplateHtml(
  html: string,
  documentConfiguration: DocumentConfiguration,
): string {
  if (!html) return html;

  const existingPages = extractTemplatePageWrappers(html.trim());
  const pageContents = existingPages.length
    ? existingPages.map((page) =>
        stripTemplatePageContentWrapper(page.content),
      )
    : [html.trim()];
  const pageRepeatFlags = existingPages.map((page) => page.canRepeat);
  return serializeTemplatePages(
    pageContents,
    documentConfiguration,
    pageRepeatFlags,
  );
}

export function serializeTemplatePages(
  pages: string[],
  documentConfiguration: DocumentConfiguration,
  pageRepeatFlags: boolean[] = [],
): string {
  const pageCount = Math.max(1, pages.length);
  const pageHtml = Array.from({ length: pageCount }, (_, index) => {
    const isLastPage = index === pageCount - 1;
    const pageBreakStyle = isLastPage
      ? "break-after: auto; page-break-after: auto;"
      : "break-after: page; page-break-after: always;";
    const pagePaddingTop =
      TEMPLATE_PAGE_LAYOUT.marginTop + TEMPLATE_PAGE_LAYOUT.contentMarginTop;
    const pagePaddingBottom =
      TEMPLATE_PAGE_LAYOUT.marginBottom + TEMPLATE_PAGE_LAYOUT.contentMarginBottom;
    const canRepeat = pageRepeatFlags[index] !== false;
    return `<div class="template-page-content" can-repeat="${canRepeat ? "" : "false"}" style="width: ${documentConfiguration.pageWidth}px; max-width: 100%; min-height: ${documentConfiguration.pageHeight}px; height: auto; padding: ${pagePaddingTop}px ${TEMPLATE_PAGE_LAYOUT.marginRight}px ${pagePaddingBottom}px ${TEMPLATE_PAGE_LAYOUT.marginLeft}px; background-color: ${documentConfiguration.backgroundColor}; box-sizing: border-box; overflow-wrap: anywhere; word-wrap: break-word; ${pageBreakStyle}">${pages[index] ?? ""}</div>`;
  });
  return pageHtml.join("");
}

export function stripTemplatePageContentWrapper(html: string): string {
  if (!html) return html;

  const trimmedHtml = html.trim();
  const pageContents = extractTemplatePageWrappers(trimmedHtml);
  if (pageContents.length) {
    return pageContents
      .map((page) => stripTemplatePageContentWrapper(page.content))
      .join("");
  }

  return trimmedHtml;
}

export function readTemplatePageRepeatFlags(html: string): boolean[] | null {
  const pages = extractTemplatePageWrappers(html.trim());
  return pages.length ? pages.map((page) => page.canRepeat) : null;
}

interface TemplatePageWrapper {
  content: string;
  canRepeat: boolean;
}

function extractTemplatePageWrappers(html: string): TemplatePageWrapper[] {
  const pageContents: TemplatePageWrapper[] = [];
  let remainingHtml = html.trim();
  let existingWrapper =
    /^<div\b[^>]*class=["'][^"']*\btemplate-page-content\b[^"']*["'][^>]*>/i.exec(
      remainingHtml,
    );
  while (existingWrapper) {
    const divTags = /<\/?div\b[^>]*>/gi;
    divTags.lastIndex = existingWrapper[0].length;
    let depth = 1;
    let matchedPageEnd = false;
    let tag: RegExpExecArray | null;
    while ((tag = divTags.exec(remainingHtml))) {
      if (/^<\/div/i.test(tag[0])) {
        depth -= 1;
        if (depth === 0) {
          const canRepeatAttribute = existingWrapper[0].match(
            /\bcan-repeat(?:\s*=\s*(["'])(.*?)\1)?/i,
          );
          const canRepeatValue = canRepeatAttribute?.[2]?.toLowerCase();
          pageContents.push({
            content: remainingHtml.slice(existingWrapper[0].length, tag.index),
            canRepeat: canRepeatValue !== "false" && canRepeatValue !== "0",
          });
          remainingHtml = remainingHtml.slice(divTags.lastIndex).trim();
          matchedPageEnd = true;
          break;
        }
      } else if (!/\/\s*>$/.test(tag[0])) {
        depth += 1;
      }
    }
    if (!matchedPageEnd) return [];
    remainingHtml = remainingHtml
      .replace(
        /^<div\b(?=[^>]*\bclass=["'][^"']*\brm-pagination-gap\b[^"']*["'])[^>]*>\s*<\/div>\s*/i,
        "",
      )
      .trim();
    existingWrapper =
      /^<div\b[^>]*class=["'][^"']*\btemplate-page-content\b[^"']*["'][^>]*>/i.exec(
        remainingHtml,
      );
  }

  if (pageContents.length && remainingHtml) {
    pageContents[pageContents.length - 1].content += remainingHtml;
  }
  return pageContents;
}

export function millimetersToPixels(millimeters: number): number {
  return Math.round((millimeters * 96) / 25.4);
}
