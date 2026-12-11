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
  // A short burst of about a second. Its canvas lets taps through.
  await confetti({
    particleCount: 45,
    spread: 70,
    startVelocity: 25,
    gravity: 1.2,
    ticks: 70,
    scalar: 0.8,
    origin: {
      x: Math.min(1, Math.max(0, (rect.left + rect.width / 2) / width)),
      y: Math.min(1, Math.max(0, (rect.top + rect.height / 2) / height)),
    },
    colors: COLORS,
    disableForReducedMotion: true,
  });
}
