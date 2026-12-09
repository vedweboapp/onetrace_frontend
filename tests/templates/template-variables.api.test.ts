import { describe, expect, it } from "vitest";
import { extractTemplateKeys } from "../../src/shared/templates/api/template-variables.api";

describe("extractTemplateKeys", () => {
  it("preserves with_label on serialized template variables", () => {
    const keys = extractTemplateKeys(
      '${key:"form_template.site_name",type:"text",with_label:true}',
      "project_forms",
    );

    expect(keys).toEqual([
      {
        Key: "site_name",
        Type: "text",
        Module: "form_template",
        with_label: true,
      },
    ]);
  });

  it("does not mark serialized variables with with_label false", () => {
    const keys = extractTemplateKeys(
      '${key:"form_template.site_name",type:"text",with_label:false}',
      "project_forms",
    );

    expect(keys).toEqual([
      {
        Key: "site_name",
        Type: "text",
        Module: "form_template",
      },
    ]);
  });
});
