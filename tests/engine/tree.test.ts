import { describe, expect, it } from "vitest";
import { defaultNode } from "@/engine/schema/defaults";
import {
  duplicateNode,
  insertNode,
  moveNode,
  removeNode,
  updateNode,
  wrapInContainer,
} from "@/engine/tree/operations";
import { findNode, getNodePath, getParentNode } from "@/engine/tree/path";

function buildTree() {
  const root = defaultNode("root", "root");
  const sec = defaultNode("section", "sec-1");
  const txt1 = defaultNode("text", "txt-1");
  const txt2 = defaultNode("text", "txt-2");
  let tree = insertNode(root, "root", 0, sec);
  tree = insertNode(tree, "sec-1", 0, txt1);
  tree = insertNode(tree, "sec-1", 1, txt2);
  return tree;
}

describe("engine/tree", () => {
  it("inserts, finds, and resolves paths", () => {
    const tree = buildTree();
    expect(findNode(tree, "txt-1")?.id).toBe("txt-1");
    expect(getNodePath(tree, "txt-2")).toEqual(["root", "sec-1", "txt-2"]);
    expect(getParentNode(tree, "txt-2")?.id).toBe("sec-1");
  });

  it("moves a node within the same parent", () => {
    const tree = buildTree();
    const moved = moveNode(tree, "txt-2", "sec-1", 0);
    const sec = findNode(moved, "sec-1");
    expect(sec?.children.map((c) => c.id)).toEqual(["txt-2", "txt-1"]);
  });

  it("duplicates a node with new ids", () => {
    const tree = buildTree();
    let seq = 0;
    const dup = duplicateNode(tree, "txt-1", () => `dup-${++seq}`);
    const sec = findNode(dup, "sec-1");
    expect(sec?.children.map((c) => c.id)).toEqual(["txt-1", "dup-1", "txt-2"]);
  });

  it("updates node styles", () => {
    const tree = buildTree();
    const updated = updateNode(tree, "txt-1", {
      styles: { desktop: { color: "#ff0000" } },
    });
    expect(findNode(updated, "txt-1")?.styles.desktop.color).toBe("#ff0000");
  });

  it("wraps a node in a container", () => {
    const tree = buildTree();
    const wrapped = wrapInContainer(tree, ["txt-1"], () => "wrap-1");
    const sec = findNode(wrapped, "sec-1");
    expect(sec?.children[0]?.id).toBe("wrap-1");
    expect(sec?.children[0]?.type).toBe("container");
    expect(sec?.children[0]?.children.map((c) => c.id)).toEqual(["txt-1"]);
  });

  it("removes a node", () => {
    const tree = buildTree();
    const removed = removeNode(tree, "txt-1");
    const sec = findNode(removed, "sec-1");
    expect(sec?.children.map((c) => c.id)).toEqual(["txt-2"]);
  });
});
