import { Node, mergeAttributes } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { RulesBlockNodeView } from "./rules-block-node-view";

export const RulesBlockExtension = Node.create({
  name: "rulesBlock",
  group: "block",
  atom: true,
  draggable: true,

  addAttributes() {
    return {
      ruleId: {
        default: null,
        parseHTML: (el) => el.getAttribute("data-rule-id"),
        renderHTML: (attrs) => (attrs.ruleId ? { "data-rule-id": String(attrs.ruleId) } : {}),
      },
      ruleLabel: {
        default: "Rule",
        parseHTML: (el) => el.getAttribute("data-rule-label") || "Rule",
        renderHTML: (attrs) =>
          attrs.ruleLabel ? { "data-rule-label": String(attrs.ruleLabel) } : {},
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="rules-block"]' }];
  },

  renderHTML({ HTMLAttributes }) {
    return [
      "div",
      mergeAttributes(HTMLAttributes, {
        "data-type": "rules-block",
        class: "rules-block-placeholder",
      }),
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(RulesBlockNodeView);
  },
});
