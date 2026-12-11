/**
 * Back and Forward return to where the page was. Views load their content
 * after they mount, so the document is not yet tall enough to scroll back
 * to that place when the router would restore it.
 */

/**
 * The Log's place is a row, not a pixel offset: its rows are virtual and
 * sized as they are measured, so after it mounts again the same offset
 * points at other workouts. The row first visible below the header, by its
 * key, and how far below the header it started.
 */
export interface LogAnchor {
  key: string;
  offset: number;
}

let leftLogAt: LogAnchor | null = null;
let pendingLog: { anchor: LogAnchor | null; top: number } | null = null;

/** Kept by the Log as it goes, in case Back returns to it */
export function saveLogAnchor(anchor: LogAnchor | null): void {
  leftLogAt = anchor;
}

/** Back or Forward is returning to the Log, which was scrolled to top */
export function restoreLog(top: number): void {
  pendingLog = { anchor: leftLogAt, top };
}

/** Where the Log should return to, once, or null */
export function takeLogRestore(): { anchor: LogAnchor | null; top: number } | null {
  const place = pendingLog;
  pendingLog = null;
  return place;
}

/** Waits for the next frame, when the virtual list has laid out and measured */
export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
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
