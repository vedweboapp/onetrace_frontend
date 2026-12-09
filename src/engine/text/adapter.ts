import type { TextDocument } from "../schema/types";

export type TextCommand =
  | { type: "toggleBold" }
  | { type: "toggleItalic" }
  | { type: "toggleUnderline" }
  | { type: "toggleStrike" }
  | { type: "setHeading"; level: 1 | 2 | 3 }
  | { type: "setParagraph" }
  | { type: "undo" }
  | { type: "redo" };

export type TextAdapterMountOptions = {
  element: HTMLElement;
  initialContent: TextDocument;
  onChange?: (doc: TextDocument) => void;
  onBlur?: () => void;
};

export interface TextEditorAdapter {
  mount(options: TextAdapterMountOptions): void;
  getContent(): TextDocument;
  setContent(doc: TextDocument): void;
  exec(command: TextCommand): boolean;
  canUndo(): boolean;
  canRedo(): boolean;
  destroy(): void;
}
