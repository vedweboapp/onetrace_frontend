import type { BlockType } from "./types";

/**
 * A section may only sit under the page root.
 * Leaves cannot have children. Containers nest.
 */
const ALLOWED_CHILDREN: Record<BlockType, readonly BlockType[]> = {
  root: ["section", "container", "text", "image", "button", "spacer", "html"],
  section: ["container", "text", "image", "button", "spacer", "html"],
  container: ["container", "text", "image", "button", "spacer", "html"],
  text: [],
  image: [],
  button: [],
  spacer: [],
  html: [],
};

export function allowedChildTypes(parent: BlockType): readonly BlockType[] {
  return ALLOWED_CHILDREN[parent];
}

export function canHaveChild(parent: BlockType, child: BlockType): boolean {
  return ALLOWED_CHILDREN[parent].includes(child);
}
