export type TreeErrorCode =
  | "not-found"
  | "cannot-remove-root"
  | "cannot-move-root"
  | "cannot-duplicate-root"
  | "cycle"
  | "index-out-of-range"
  | "duplicate-id"
  | "constraint"
  | "not-siblings"
  | "not-contiguous"
  | "empty-selection"
  | "invalid-node";

export class TreeError extends Error {
  readonly code: TreeErrorCode;

  constructor(code: TreeErrorCode, message: string) {
    super(message);
    this.name = "TreeError";
    this.code = code;
  }
}
