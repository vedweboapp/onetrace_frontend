import { Editor, type JSONContent } from "@tiptap/core";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import type { TextDocument } from "../../../schema/types";
import type { TextAdapterMountOptions, TextCommand, TextEditorAdapter } from "../../adapter";

function toTiptapJson(doc: TextDocument): JSONContent {
  return doc as unknown as JSONContent;
}

function fromTiptapJson(json: JSONContent): TextDocument {
  return {
    type: "doc",
    content: Array.isArray(json.content) ? (json.content as TextDocument["content"]) : [],
  };
}

export class TiptapTextAdapter implements TextEditorAdapter {
  private editor: Editor | null = null;
  private lastDoc: TextDocument = { type: "doc", content: [] };

  mount(options: TextAdapterMountOptions): void {
    this.destroy();
    this.lastDoc = options.initialContent;

    this.editor = new Editor({
      element: options.element,
      extensions: [StarterKit, Underline],
      content: toTiptapJson(options.initialContent),
      autofocus: "end",
      onUpdate: ({ editor }) => {
        const next = fromTiptapJson(editor.getJSON());
        this.lastDoc = next;
        options.onChange?.(next);
      },
      onBlur: () => {
        options.onBlur?.();
      },
    });
  }

  getContent(): TextDocument {
    if (!this.editor) return this.lastDoc;
    return fromTiptapJson(this.editor.getJSON());
  }

  setContent(doc: TextDocument): void {
    this.lastDoc = doc;
    if (!this.editor) return;
    this.editor.commands.setContent(toTiptapJson(doc), { emitUpdate: false });
  }

  exec(command: TextCommand): boolean {
    if (!this.editor) return false;
    const chain = this.editor.chain().focus();
    switch (command.type) {
      case "toggleBold":
        return chain.toggleBold().run();
      case "toggleItalic":
        return chain.toggleItalic().run();
      case "toggleUnderline":
        return chain.toggleUnderline().run();
      case "toggleStrike":
        return chain.toggleStrike().run();
      case "setHeading":
        return chain.setHeading({ level: command.level }).run();
      case "setParagraph":
        return chain.setParagraph().run();
      case "undo":
        return chain.undo().run();
      case "redo":
        return chain.redo().run();
    }
  }

  canUndo(): boolean {
    return this.editor?.can().undo() ?? false;
  }

  canRedo(): boolean {
    return this.editor?.can().redo() ?? false;
  }

  destroy(): void {
    if (this.editor) {
      this.editor.destroy();
      this.editor = null;
    }
  }
}

export function createTiptapTextAdapter(): TextEditorAdapter {
  return new TiptapTextAdapter();
}
