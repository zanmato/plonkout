/**
 * Back and Forward return to where the page was. Views load their content
 * after they mount, so the document is not yet tall enough to scroll back
 * to that place when the router would restore it.
 */

/** Where the Log should return to, taken by the Log once its rows are in */
let pendingLog: number | null = null;

export function restoreLogTo(top: number): void {
  pendingLog = top;
}

/** The place the Log should return to, once, or null */
export function takeLogRestore(): number | null {
  const top = pendingLog;
  pendingLog = null;
  return top;
}

/** Whether the document reaches far enough to show the page from top */
export function tallEnoughFor(top: number): boolean {
  return document.documentElement.scrollHeight >= top + window.innerHeight;
}

/**
 * Resolves with the saved place once the document is tall enough for it, or
 * after a while with whatever height it has by then.
 */
export function whenTallEnough(top: number, waitMs = 1500): Promise<{ top: number }> {
  const until = Date.now() + waitMs;
  return new Promise((resolve) => {
    const check = () => {
      if (tallEnoughFor(top) || Date.now() >= until) resolve({ top });
      else requestAnimationFrame(check);
    };
    check();
  });
}
