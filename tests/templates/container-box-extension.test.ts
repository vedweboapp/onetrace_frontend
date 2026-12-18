import { getSchema, Node } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import { describe, expect, it } from "vitest";
import { ContainerBoxExtension } from "../../src/shared/templates/components/builder/container-box-extension";

describe("Template editor schema", () => {
  it("can fill the root document with the custom paragraph extension", () => {
    const paragraph = Node.create({
      name: "paragraph",
      group: "block",
      content: "inline*",
      priority: 110,
    });
    const schema = getSchema([StarterKit.configure({ paragraph: false }), paragraph]);

    expect(() => schema.nodes.doc.createAndFill()).not.toThrow();
  });
});

describe("ContainerBoxExtension", () => {
  it("creates an empty box with a paragraph instead of recursively filling block content", () => {
    const paragraph = Node.create({
      name: "paragraph",
      group: "block",
      content: "inline*",
      priority: 110,
    });
    const schema = getSchema([
      StarterKit.configure({ paragraph: false }),
      paragraph,
      ContainerBoxExtension,
    ]);
    const containerBox = schema.nodes.containerBox.createAndFill();

    expect(containerBox).not.toBeNull();
    expect(containerBox?.firstChild?.type.name).toBe("paragraph");
  });
});
