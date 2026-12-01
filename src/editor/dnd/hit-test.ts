export type Rect = {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
};

export type DropTarget = {
  parentId: string;
  index: number;
  indicatorRect: Rect;
};

export function resolveDropIndex(
  childRects: Rect[],
  pointerX: number,
  pointerY: number,
  direction: "row" | "column",
  previousIndex: number | null = null,
  hysteresisPx = 6,
): number {
  if (childRects.length === 0) return 0;

  let bestIndex = childRects.length;
  for (let i = 0; i < childRects.length; i++) {
    const r = childRects[i];
    const mid = direction === "row" ? r.left + r.width / 2 : r.top + r.height / 2;
    const pos = direction === "row" ? pointerX : pointerY;
    const threshold =
      previousIndex === i ? mid - hysteresisPx : previousIndex === i + 1 ? mid + hysteresisPx : mid;

    if (pos < threshold) {
      bestIndex = i;
      break;
    }
  }
  return bestIndex;
}
