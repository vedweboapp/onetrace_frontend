import { describe, expect, it } from "vitest";
import { resolveDropIndex, type Rect } from "@/editor/dnd/hit-test";

describe("editor/dnd/hit-test", () => {
  const rects: Rect[] = [
    { left: 0, top: 0, right: 100, bottom: 40, width: 100, height: 40 },
    { left: 0, top: 50, right: 100, bottom: 90, width: 100, height: 40 },
  ];

  it("resolves column drop index before and after children", () => {
    expect(resolveDropIndex(rects, 50, 10, "column")).toBe(0);
    expect(resolveDropIndex(rects, 50, 60, "column")).toBe(1);
    expect(resolveDropIndex(rects, 50, 85, "column")).toBe(2);
  });

  it("returns 0 for empty container", () => {
    expect(resolveDropIndex([], 10, 10, "row")).toBe(0);
  });
});
