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

  it("preserves the Action Plane marker on container boxes", () => {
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
    const actionPlane = schema.nodes.containerBox.create({
      action_plane: "true",
    });

    expect(actionPlane.attrs.action_plane).toBe("true");
    const rendered = schema.nodes.containerBox.spec.toDOM?.(actionPlane);
    expect(Array.isArray(rendered)).toBe(true);
    if (Array.isArray(rendered)) {
      expect(rendered[1]).toMatchObject({ action_plane: "true" });
    }
  });
});
