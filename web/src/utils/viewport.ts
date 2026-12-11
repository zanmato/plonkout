/**
 * iOS does not always give the page its height back when the keyboard is
 * dismissed (6051d2c), so the visible height is kept in
 * --actual-viewport-height and a reflow is forced. The reflow comes from
 * reading the layout, never from a transform on body, which would make body
 * the box the fixed dock and sheets are placed in and make them jump by the
 * scroll offset for a frame.
 */
export function followVisualViewport(): void {
  const visual = window.visualViewport;
  if (!visual) return;
  document.documentElement.style.setProperty("--actual-viewport-height", `${visual.height}px`);
  void document.body.offsetHeight;
}
