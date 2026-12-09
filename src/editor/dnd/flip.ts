export function measureRects(elements: HTMLElement[]): Map<HTMLElement, DOMRect> {
  const map = new Map<HTMLElement, DOMRect>();
  for (const el of elements) {
    map.set(el, el.getBoundingClientRect());
  }
  return map;
}

export function animateFlip(
  before: Map<HTMLElement, DOMRect>,
  durationMs = 150,
): void {
  const after = new Map<HTMLElement, DOMRect>();
  for (const el of before.keys()) {
    if (el.isConnected) {
      after.set(el, el.getBoundingClientRect());
    }
  }

  for (const [el, first] of before.entries()) {
    const last = after.get(el);
    if (!last) continue;
    const dx = first.left - last.left;
    const dy = first.top - last.top;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;

    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)` },
        { transform: "translate(0, 0)" },
      ],
      {
        duration: durationMs,
        easing: "cubic-bezier(0.2, 0, 0, 1)",
      },
    );
  }
}
