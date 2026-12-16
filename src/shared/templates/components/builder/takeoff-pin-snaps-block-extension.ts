import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { TakeoffPinSnapsBlockNodeView } from "./takeoff-pin-snaps-block-node-view";

export const TakeoffPinSnapsBlockExtension = Node.create({
  name: "takeoffPinSnapsBlock",
  group: "block",
  atom: true,
  draggable: true,
  priority: 100,

  addAttributes() {
    return {
      has_takeoff_snap: {
        default: "true",
        parseHTML: (element) => element.getAttribute("has_takeoff_snap") ?? "true",
        renderHTML: (attributes) => ({ has_takeoff_snap: attributes.has_takeoff_snap }),
      },
    };
  },

  parseHTML() {
    return [{ tag: "div[has_takeoff_snap]" }];
  },

  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes)];
  },

  addNodeView() {
    return ReactNodeViewRenderer(TakeoffPinSnapsBlockNodeView);
  },
});
