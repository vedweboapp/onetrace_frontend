import type { Node } from "../schema/types";

export function findNode(root: Node, nodeId: string): Node | null {
  if (root.id === nodeId) return root;
  for (const child of root.children) {
    const found = findNode(child, nodeId);
    if (found) return found;
  }
  return null;
}

/** Ids from the root down to the node, including both. */
export function getNodePath(root: Node, nodeId: string): string[] | null {
  if (root.id === nodeId) return [root.id];
  for (const child of root.children) {
    const childPath = getNodePath(child, nodeId);
    if (childPath) return [root.id, ...childPath];
  }
  return null;
}

export function getParentNode(root: Node, nodeId: string): Node | null {
  const path = getNodePath(root, nodeId);
  if (!path || path.length < 2) return null;
  return findNode(root, path[path.length - 2] ?? "");
}

export function getChildIndex(parent: Node, nodeId: string): number {
  return parent.children.findIndex((child) => child.id === nodeId);
}

export function collectIds(node: Node): string[] {
  const ids = [node.id];
  for (const child of node.children) ids.push(...collectIds(child));
  return ids;
}
