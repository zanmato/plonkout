/**
 * Confetti for a new record, from where it was set. canvas-confetti loads on
 * the first record, so it stays out of the main bundle.
 */

/** Purple primary, the warm up orange and white */
const COLORS = ["#a855f7", "#c084fc", "#f97316", "#ffffff"];

export async function celebrate(from: Element): Promise<void> {
  const rect = from.getBoundingClientRect();
  const width = window.innerWidth || 1;
  const height = window.innerHeight || 1;
  const { default: confetti } = await import("canvas-confetti");
  // A slow, roomy burst of about two and a half seconds. Its canvas lets taps through.
  await confetti({
    particleCount: 80,
    spread: 90,
    startVelocity: 30,
    gravity: 0.7,
    decay: 0.92,
    drift: 0,
    ticks: 160,
    scalar: 1.1,
    origin: {
      x: Math.min(1, Math.max(0, (rect.left + rect.width / 2) / width)),
      y: Math.min(1, Math.max(0, (rect.top + rect.height / 2) / height)),
    },
    colors: COLORS,
    disableForReducedMotion: true,
  });
}
