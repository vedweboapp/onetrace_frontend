import { canHaveChild } from "../schema/constraints";
import { defaultNode } from "../schema/defaults";
import { SchemaError } from "../schema/errors";
import { createId } from "../schema/ids";
import type { BlockType, ContainerProps, Css, Node, NodeStyles } from "../schema/types";
import { validateNode } from "../schema/validate";
import { TreeError } from "./errors";
import { collectIds, findNode, getChildIndex, getParentNode } from "./path";

export type StylePatch = {
  desktop?: Css;
  /** `null` removes the tablet override. */
  tablet?: Css | null;
  /** `null` removes the mobile override. */
  mobile?: Css | null;
};

export type NodePatch = {
  props?: Record<string, unknown>;
  styles?: StylePatch;
};

function replaceNode(root: Node, id: string, replacer: (node: Node) => Node): Node {
  if (root.id === id) return replacer(root);
  let changed = false;
  const children = root.children.map((child) => {
    const next = replaceNode(child, id, replacer);
    if (next !== child) changed = true;
    return next;
  });
  if (!changed) return root;
  return { ...root, children };
}

function acceptNode(node: unknown, parentType: BlockType | null): Node {
  try {
    return validateNode(node, parentType);
  } catch (error) {
    if (error instanceof SchemaError && error.code === "constraint") {
      throw new TreeError("constraint", error.message);
    }
    if (error instanceof SchemaError) throw new TreeError("invalid-node", error.message);
    throw error;
  }
}

function assertFreshIds(root: Node, incoming: Node): void {
  const seen = new Set<string>();
  for (const id of collectIds(incoming)) {
    if (seen.has(id)) throw new TreeError("duplicate-id", `Duplicate id in inserted subtree: ${id}`);
    seen.add(id);
  }
  const existing = new Set(collectIds(root));
  for (const id of seen) {
    if (existing.has(id)) throw new TreeError("duplicate-id", `Id already exists: ${id}`);
  }
}

export function insertNode(root: Node, parentId: string, index: number, node: Node): Node {
  const parent = findNode(root, parentId);
  if (!parent) throw new TreeError("not-found", `Parent not found: ${parentId}`);
  if (index < 0 || index > parent.children.length) {
    throw new TreeError("index-out-of-range", `Index ${index} is outside 0..${parent.children.length}`);
  }
  const validated = acceptNode(node, parent.type);
  assertFreshIds(root, validated);
  return replaceNode(root, parentId, (current) => {
    const children = current.children.slice();
    children.splice(index, 0, validated);
    return { ...current, children };
  });
}

export function removeNode(root: Node, nodeId: string): Node {
  if (root.id === nodeId) throw new TreeError("cannot-remove-root", "Cannot remove the page root");
  const parent = getParentNode(root, nodeId);
  if (!parent) throw new TreeError("not-found", `Node not found: ${nodeId}`);
  return replaceNode(root, parent.id, (current) => ({
    ...current,
    children: current.children.filter((child) => child.id !== nodeId),
  }));
}

/**
 * `index` is the child's index in the destination after the node has been removed.
 * Moving `[a, b, c]` node `a` to index 2 yields `[b, c, a]`.
 */
export function moveNode(root: Node, nodeId: string, parentId: string, index: number): Node {
  if (root.id === nodeId) throw new TreeError("cannot-move-root", "Cannot move the page root");
  const node = findNode(root, nodeId);
  const currentParent = getParentNode(root, nodeId);
  if (!node || !currentParent) throw new TreeError("not-found", `Node not found: ${nodeId}`);
  if (nodeId === parentId || findNode(node, parentId)) {
    throw new TreeError("cycle", "Cannot move a node into itself or a descendant");
  }
  const destination = findNode(root, parentId);
  if (!destination) throw new TreeError("not-found", `Parent not found: ${parentId}`);
  const removed = removeNode(root, nodeId);
  const destinationAfter = findNode(removed, parentId);
  if (!destinationAfter) throw new TreeError("not-found", `Parent not found: ${parentId}`);
  if (index < 0 || index > destinationAfter.children.length) {
    throw new TreeError("index-out-of-range", `Index ${index} is outside 0..${destinationAfter.children.length}`);
  }
  return insertNode(removed, parentId, index, node);
}

function remapIds(node: Node, nextId: () => string): Node {
  return {
    ...node,
    id: nextId(),
    children: node.children.map((child) => remapIds(child, nextId)),
  };
}

export function duplicateNode(root: Node, nodeId: string, nextId: () => string = createId): Node {
  if (root.id === nodeId) throw new TreeError("cannot-duplicate-root", "Cannot duplicate the page root");
  const node = findNode(root, nodeId);
  const parent = getParentNode(root, nodeId);
  if (!node || !parent) throw new TreeError("not-found", `Node not found: ${nodeId}`);
  const copy = remapIds(node, nextId);
  const index = getChildIndex(parent, nodeId);
  return insertNode(root, parent.id, index + 1, copy);
}

function applyStylePatch(styles: NodeStyles, patch: StylePatch | undefined): NodeStyles {
  if (!patch) return styles;
  const next: NodeStyles = {
    desktop: patch.desktop ? { ...styles.desktop, ...patch.desktop } : styles.desktop,
  };
  if (patch.tablet === null) {
    // cleared
  } else if (patch.tablet) {
    next.tablet = { ...styles.tablet, ...patch.tablet };
  } else if (styles.tablet) {
    next.tablet = styles.tablet;
  }
  if (patch.mobile === null) {
    // cleared
  } else if (patch.mobile) {
    next.mobile = { ...styles.mobile, ...patch.mobile };
  } else if (styles.mobile) {
    next.mobile = styles.mobile;
  }
  return next;
}

export function updateNode(root: Node, nodeId: string, patch: NodePatch): Node {
  const current = findNode(root, nodeId);
  if (!current) throw new TreeError("not-found", `Node not found: ${nodeId}`);
  const parent = getParentNode(root, nodeId);
  const candidate = {
    id: current.id,
    type: current.type,
    props: patch.props ? { ...current.props, ...patch.props } : current.props,
    styles: applyStylePatch(current.styles, patch.styles),
    children: current.children,
  };
  const validated = acceptNode(candidate, parent ? parent.type : null);
  return replaceNode(root, nodeId, () => validated);
}

/**
 * Wraps contiguous siblings in a new container, in their current order.
 * The index passed to callers is the position of the first wrapped node.
 */
export function wrapInContainer(
  root: Node,
  nodeIds: readonly string[],
  nextId: () => string = createId,
  props?: Partial<ContainerProps>,
): Node {
  if (nodeIds.length === 0) throw new TreeError("empty-selection", "No nodes to wrap");
  const parents = nodeIds.map((id) => {
    const parent = getParentNode(root, id);
    if (!parent || !findNode(root, id)) throw new TreeError("not-found", `Node not found: ${id}`);
    return parent;
  });
  const parent = parents[0];
  if (!parent || parents.some((item) => item.id !== parent.id)) {
    throw new TreeError("not-siblings", "Wrapped nodes must share a parent");
  }
  if (!canHaveChild(parent.type, "container")) {
    throw new TreeError("constraint", `${parent.type} cannot contain container`);
  }
  const indexes = nodeIds.map((id) => getChildIndex(parent, id));
  if (new Set(indexes).size !== indexes.length) {
    throw new TreeError("duplicate-id", "Wrapped selection contains a duplicate id");
  }
  const sorted = [...indexes].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i += 1) {
    if (sorted[i] !== (sorted[i - 1] ?? 0) + 1) {
      throw new TreeError("not-contiguous", "Wrapped nodes must be contiguous siblings");
    }
  }
  const start = sorted[0] ?? 0;
  const wrapped = parent.children.slice(start, start + sorted.length);
  for (const child of wrapped) {
    if (!canHaveChild("container", child.type)) {
      throw new TreeError("constraint", `container cannot contain ${child.type}`);
    }
  }
  const base = defaultNode("container", nextId());
  if (base.type !== "container") throw new TreeError("invalid-node", "Expected a container");
  const container = acceptNode(
    { ...base, props: { ...base.props, ...props }, children: wrapped },
    parent.type,
  );
  if (collectIds(root).includes(container.id)) {
    throw new TreeError("duplicate-id", `Id already exists: ${container.id}`);
  }
  return replaceNode(root, parent.id, (current) => {
    const children = current.children.slice();
    children.splice(start, wrapped.length, container);
    return { ...current, children };
  });
}
