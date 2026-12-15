/**
 * Confetti for a new record, from where it was set. canvas-confetti loads on
 * the first record, so it stays out of the main bundle.
 */

/** Purple primary, the warm up orange and white */
const COLORS = ["#a855f7", "#c084fc", "#f97316", "#ffffff"];

/**
 * A canvas of its own over the layout viewport. It hangs off <html>, not
 * <body>, so a transform on the body (the iOS select blur fix) cannot pin it
 * to the top of the page.
 */
function overlay(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  Object.assign(canvas.style, {
    position: "fixed",
    top: "0",
    left: "0",
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    zIndex: "100",
  });
  document.documentElement.appendChild(canvas);
  return canvas;
}

export async function celebrate(from: Element): Promise<void> {
  const { default: confetti } = await import("canvas-confetti");
  const canvas = overlay();
  try {
    // Measured against the canvas itself, as the window's size is the visual
    // viewport on iOS while the keyboard is up, not what the canvas covers
    const rect = from.getBoundingClientRect();
    const area = canvas.getBoundingClientRect();
    const width = area.width || 1;
    const height = area.height || 1;
    const fire = confetti.create(canvas, { resize: true });
    // A slow, roomy burst of about two and a half seconds. Its canvas lets taps through.
    await fire({
      particleCount: 80,
      spread: 90,
      startVelocity: 30,
      gravity: 0.7,
      decay: 0.92,
      drift: 0,
      ticks: 160,
      scalar: 1.1,
      origin: {
        x: Math.min(1, Math.max(0, (rect.left + rect.width / 2 - area.left) / width)),
        y: Math.min(1, Math.max(0, (rect.top + rect.height / 2 - area.top) / height)),
      },
      colors: COLORS,
      disableForReducedMotion: true,
    });
  } finally {
    canvas.remove();
  }
}
