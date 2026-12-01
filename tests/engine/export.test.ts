import { describe, expect, it } from "vitest";
import { exportPage } from "@/engine/export/export-page";
import { samplePage } from "@/engine/schema/sample-page";

describe("engine/export", () => {
  it("exports HTML and CSS from a Page", () => {
    const { html, css } = exportPage(samplePage);
    expect(html).toContain('data-node-id="root"');
    expect(css).toContain(".node-root");
  });
});
