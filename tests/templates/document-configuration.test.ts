import { describe, expect, it } from "vitest";
import { buildTemplateSavePayload } from "../../src/shared/templates/api/template-variables.api";
import {
  DEFAULT_DOCUMENT_CONFIGURATION,
  DOCUMENT_PRESETS,
  millimetersToPixels,
  readDocumentConfiguration,
  stripDocumentConfiguration,
  toPageConfigurationPayload,
} from "../../src/shared/templates/components/builder/document-configuration";

describe("page configuration payload", () => {
  it("provides B4 and B5 page dimensions in pixels", () => {
    const bSeriesSizes = [
      ["B4", 250, 353],
      ["B5", 176, 250],
    ] as const;

    for (const [preset, widthMm, heightMm] of bSeriesSizes) {
      expect(DOCUMENT_PRESETS[preset]).toMatchObject({
        pageWidth: millimetersToPixels(widthMm),
        pageHeight: millimetersToPixels(heightMm),
      });
    }
  });

  it("serializes the preset and pixel dimensions into the page_config shape", () => {
    const configuration = {
      preset: "A5" as const,
      pageWidth: 720,
      pageHeight: 960,
      backgroundColor: "#f2eee8",
    };
    const pageConfig = toPageConfigurationPayload(configuration);

    expect(pageConfig).toEqual({
      preset: "A5",
      width: 720,
      height: 960,
      background_color: "#f2eee8",
    });
    expect(readDocumentConfiguration(pageConfig)).toEqual(configuration);
  });

  it("sends page_config as JSON in the multipart template payload", () => {
    const pageConfig = {
      preset: "A4",
      width: 794,
      height: 1123,
      background_color: "#ffffff",
    };
    const payload = buildTemplateSavePayload({
      name: "Template",
      content: "<p>Template content</p>",
      page_config: pageConfig,
    });

    expect(payload.get("page_config")).toBe(JSON.stringify(pageConfig));
  });

  it("restores defaults when a page_config is missing", () => {
    expect(readDocumentConfiguration(undefined)).toEqual(DEFAULT_DOCUMENT_CONFIGURATION);
  });

  it("reads legacy metadata and strips it from the editor content", () => {
    const content =
      '<!-- template-document-config:v1 {"preset":"CUSTOM","pageWidth":720,"pageHeight":960,"backgroundColor":"#f2eee8"} --><p>Template</p>';

    expect(readDocumentConfiguration(undefined, content)).toEqual({
      preset: "CUSTOM",
      pageWidth: 720,
      pageHeight: 960,
      backgroundColor: "#f2eee8",
    });
    expect(stripDocumentConfiguration(content)).toBe("<p>Template</p>");
  });
});
