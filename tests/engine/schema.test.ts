import { describe, expect, it } from "vitest";
import { defaultNode } from "@/engine/schema/defaults";
import { loadPage, migratePage } from "@/engine/schema/migrate";
import { resolveStyles } from "@/engine/schema/resolve-styles";
import { samplePage } from "@/engine/schema/sample-page";
import { PAGE_SCHEMA_VERSION } from "@/engine/schema/types";
import { validatePage } from "@/engine/schema/validate";

describe("engine/schema", () => {
  it("validates samplePage without errors", () => {
    expect(() => validatePage(samplePage)).not.toThrow();
    expect(samplePage.version).toBe(PAGE_SCHEMA_VERSION);
  });

  it("creates valid default nodes for each block type", () => {
    const section = defaultNode("section", "sec-1");
    const container = defaultNode("container", "cnt-1");
    const text = defaultNode("text", "txt-1");
    const button = defaultNode("button", "btn-1");

    expect(section.type).toBe("section");
    expect(container.type).toBe("container");
    expect(text.type).toBe("text");
    expect(button.type).toBe("button");
  });

  it("cascades styles desktop -> tablet -> mobile", () => {
    const styles = {
      desktop: { padding: "24px", color: "#111111" },
      tablet: { padding: "16px" },
      mobile: { color: "#222222" },
    };

    expect(resolveStyles(styles, "desktop")).toEqual({ padding: "24px", color: "#111111" });
    expect(resolveStyles(styles, "tablet")).toEqual({ padding: "16px", color: "#111111" });
    expect(resolveStyles(styles, "mobile")).toEqual({ padding: "16px", color: "#222222" });
  });

  it("migrates and loads a page", () => {
    const migrated = migratePage(samplePage);
    const loaded = loadPage(migrated);
    expect(loaded.id).toBe(samplePage.id);
    expect(loaded.version).toBe(PAGE_SCHEMA_VERSION);
  });
});
