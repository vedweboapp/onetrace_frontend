import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { blockRegistry, PageRenderer } from "@/engine/registry/render-page";
import { samplePage } from "@/engine/schema/sample-page";

describe("engine/registry/render-page", () => {
  it("registers all block types", () => {
    expect(Object.keys(blockRegistry).sort()).toEqual([
      "button",
      "container",
      "html",
      "image",
      "root",
      "section",
      "spacer",
      "text",
    ]);
  });

  it("renders samplePage to HTML", () => {
    const html = renderToStaticMarkup(<PageRenderer page={samplePage} breakpoint="desktop" />);
    expect(html).toContain('data-node-id="root"');
    expect(html).toContain('data-node-type="section"');
  });
});
