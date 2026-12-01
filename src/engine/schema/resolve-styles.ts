import type { Breakpoint, Css, NodeStyles } from "./types";

/** Later breakpoints inherit earlier ones and override individual keys. */
export function resolveStyles(styles: NodeStyles, breakpoint: Breakpoint): Css {
  if (breakpoint === "desktop") return { ...styles.desktop };
  if (breakpoint === "tablet") return { ...styles.desktop, ...styles.tablet };
  return { ...styles.desktop, ...styles.tablet, ...styles.mobile };
}
