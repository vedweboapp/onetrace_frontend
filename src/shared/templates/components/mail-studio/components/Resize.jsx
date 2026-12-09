"use client";
import { useRef } from "react";
// Pointer capture keeps resizing active when the pointer leaves the block.
export default function useResize(b, change) {
  const drag = useRef(null);
  function begin(e) {
    const target = e.target,
      table = target.closest("table"),
      rect = target.getBoundingClientRect();
    if (!b || !["Spacer", "Table", "Subform"].includes(b.type)) return;
    if (b.type === "Spacer") {
      if (e.clientY < e.currentTarget.getBoundingClientRect().bottom - 10)
        return;
      drag.current = { axis: "y", start: e.clientY };
    } else {
      if (
        !table ||
        !["TD", "TH"].includes(target.tagName) ||
        e.clientX < rect.right - 12
      )
        return;
      const cells = [...target.parentElement.cells],
        i = cells.indexOf(target);
      if (i === cells.length - 1) return;
      drag.current = {
        axis: "x",
        start: e.clientX,
        i,
        total: table.getBoundingClientRect().width,
        widths: cells.map(
          (c) =>
            (c.getBoundingClientRect().width /
              table.getBoundingClientRect().width) *
            100,
        ),
      };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }
  function end(e) {
    const dragState = drag.current;
    drag.current = null;
    if (!dragState) return;
    if (dragState.axis === "y") {
      change({
        height: Math.max(
          1,
          Math.min(300, +b.height + e.clientY - dragState.start),
        ),
      });
      return;
    }
    const { widths, i, total, start } = dragState,
      delta = Math.max(
        3 - widths[i],
        Math.min(widths[i + 1] - 3, ((e.clientX - start) / total) * 100),
      );
    widths[i] += delta;
    widths[i + 1] -= delta;
    change({ colWidths: widths.map((n) => Math.round(n * 10) / 10) });
  }
  return {
    onPointerDown: begin,
    onPointerUp: end,
    onPointerCancel: () => {
      drag.current = null;
    },
  };
}
